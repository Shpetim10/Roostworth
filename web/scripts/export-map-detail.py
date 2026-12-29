"""Export display-only detail and genuine names from the existing Albania GeoPackage.

Run from the repository root: python web/scripts/export-map-detail.py path/to/albania.gpkg
Does not import the ML loader or read/write any model, listing or places table.
Existing coarse exports and prediction bounds are never rewritten.
"""

import argparse
import json
from pathlib import Path

import geopandas as gpd
import pandas as pd
import shapely
from shapely.geometry import mapping

WEB = Path(__file__).resolve().parents[1]
CONFIG = json.loads((WEB / "lib/basemap.json").read_text(encoding="utf-8"))
MAIN = {"trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"}
GREEN = {"park", "recreation_ground", "garden", "grass"}
LANDMARKS = {"museum", "monument", "castle", "attraction", "stadium", "town_hall", "theatre"}
PUBLIC = {
    "hospital",
    "university",
    "college",
    "school",
    "library",
    "courthouse",
    "community_centre",
    "police",
    "fire_station",
    "post_office",
    "arts_centre",
}


def collection(features):
    return {"type": "FeatureCollection", "features": features}


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"


def write(path, value, limit):
    text = encode(value)
    if len(text.encode("utf-8")) >= limit:
        raise ValueError(f"{path.name} exceeds the existing per-file size limit")
    path.write_text(text, encoding="utf-8", newline="\n")


def export(path: Path, output: Path, config=CONFIG):
    bounds = config["bounds"]
    limit = config["maxBytesPerLayer"]
    available = set(gpd.list_layers(path).name)
    missing = []
    box = gpd.GeoSeries([shapely.box(*bounds)], crs=4326).to_crs(32634).iloc[0]

    def read(layer):
        if layer not in available:
            missing.append(layer)
            return gpd.GeoDataFrame(columns=["osm_id", "fclass", "name", "geometry"], crs=32634)
        table = gpd.read_file(path, layer=layer, bbox=tuple(bounds), columns=["osm_id", "fclass", "name"])
        table = table.to_crs(32634)
        table.geometry = table.geometry.make_valid()
        return gpd.clip(table, box, keep_geom_type=True).sort_values("osm_id")

    roads = read("gis_osm_roads_free")
    if roads.empty:
        raise ValueError("The original source has no roads within the existing display coverage")
    water = pd.concat([read("gis_osm_water_a_free"), read("gis_osm_waterways_free")])
    green = read("gis_osm_landuse_a_free")
    green = green[green.fclass.isin(GREEN)]
    buildings = read("gis_osm_buildings_a_free")
    places = pd.concat([read("gis_osm_places_free"), read("gis_osm_places_a_free")])
    districts = read("gis_osm_adminareas_a_free")
    districts = districts[districts.fclass.isin({"admin_level8", "admin_level9"})]
    pois = pd.concat([read("gis_osm_pois_free"), read("gis_osm_pois_a_free")])
    pois = pois[pois.fclass.isin(LANDMARKS | PUBLIC | {"park"})]
    worship = pd.concat([read("gis_osm_pofw_free"), read("gis_osm_pofw_a_free")])
    squares = roads[
        roads.fclass.eq("pedestrian") & roads.name.fillna("").str.contains("shesh|square", case=False)
    ]

    labels = []
    seen = {}
    for category, table in [
        ("place", places),
        ("district", districts),
        ("park", green),
        ("water", water),
        ("landmark", pois),
        ("landmark", worship),
        ("square", squares),
        ("building", buildings),
    ]:
        for row in table.itertuples():
            if not isinstance(row.name, str) or not row.name.strip():
                continue
            point = row.geometry.representative_point()
            key = row.name.strip().casefold()
            if category == "district" and key in seen:
                continue
            if any(point.distance(other) < 120 for other in seen.get(key, [])):
                continue
            seen.setdefault(key, []).append(point)
            if category == "place":
                zoom = 11 if row.fclass in {"national_capital", "city", "suburb"} else 13
            elif category == "district":
                zoom = 11 if row.fclass == "admin_level8" else 13
            elif category == "building":
                zoom = 17
            elif category == "square":
                zoom = 14
            elif category in {"park", "water"}:
                zoom = 11 if row.geometry.area > 100_000 else 14
            else:
                zoom = 13 if row.fclass in LANDMARKS else 16
            shape = gpd.GeoSeries([point], crs=32634).to_crs(4326).iloc[0]
            labels.append(
                {
                    "type": "Feature",
                    "properties": {
                        "name": row.name.strip(),
                        "kind": category,
                        "type": row.fclass,
                        "minzoom": zoom,
                        "rank": zoom,
                    },
                    "geometry": mapping(shape),
                }
            )

    road_labels = []
    named = roads[roads.name.notna() & roads.name.ne("") & roads.fclass.isin(MAIN)]
    for (name, kind), table in named.groupby(["name", "fclass"], sort=True):
        shape = shapely.line_merge(shapely.union_all(table.geometry.to_numpy())).simplify(2)
        shape = gpd.GeoSeries([shape], crs=32634).to_crs(4326).iloc[0]
        road_labels.append(
            {"type": "Feature", "properties": {"name": name, "type": kind}, "geometry": mapping(shape)}
        )

    details = []
    counts = {}
    for category, table in [("road", roads), ("building", buildings), ("park", green), ("water", water)]:
        counts[category] = len(table)
        table = table.copy()
        table.geometry = table.geometry.simplify(0.4, preserve_topology=True)
        table = table.to_crs(4326)
        for row in table.itertuples():
            if row.geometry.is_empty:
                continue
            properties = {"kind": category, "type": row.fclass}
            if category == "road" and isinstance(row.name, str) and row.name.strip():
                properties["name"] = row.name.strip()
            details.append({"type": "Feature", "properties": properties, "geometry": row.geometry})
    frame = gpd.GeoDataFrame(details, geometry="geometry", crs=4326)
    output.mkdir(parents=True, exist_ok=True)
    tiles = []

    def tile(tile_bounds, name):
        clipped = gpd.clip(frame, shapely.box(*tile_bounds)).explode(index_parts=False).sort_index()
        if clipped.empty:
            return
        features = [
            {
                "type": "Feature",
                "properties": row.properties,
                "geometry": mapping(shapely.set_precision(row.geometry, 0.000001)),
            }
            for row in clipped.itertuples()
            if not row.geometry.is_empty
        ]
        value = collection(features)
        if len(encode(value).encode("utf-8")) >= limit:
            west, south, east, north = tile_bounds
            if east - west < 0.0001 or north - south < 0.0001:
                raise ValueError("A source feature cannot fit within the per-file size limit")
            x, y = (west + east) / 2, (south + north) / 2
            for i, part in enumerate(
                [(west, south, x, y), (x, south, east, y), (west, y, x, north), (x, y, east, north)]
            ):
                tile(part, f"{name}-{i}")
            return
        filename = f"{name}.geojson"
        write(output / filename, value, limit)
        tiles.append({"file": filename, "bounds": tile_bounds, "features": len(features)})

    tile(bounds, "context")
    write(output / "labels.geojson", collection(sorted(labels, key=lambda f: f["properties"]["rank"])), limit)
    write(output / "road-labels.geojson", collection(road_labels), limit)
    manifest = {
        "source": "Existing Geofabrik Albania OpenStreetMap GeoPackage",
        "bounds": bounds,
        "simplificationMetres": 0.4,
        "counts": counts,
        "labels": len(labels),
        "roadLabels": len(road_labels),
        "missingLayers": missing,
        "tiles": tiles,
    }
    write(output / "manifest.json", manifest, limit)
    print(json.dumps(manifest, ensure_ascii=True, indent=2))
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("geopackage", type=Path)
    parser.add_argument("--output", type=Path, default=WEB / "public/map/detail")
    args = parser.parse_args()
    export(args.geopackage, args.output)
