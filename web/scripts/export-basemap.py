"""Export display-only context from the existing local Geofabrik GeoPackage.

Usage, from the repository root:
  .venv/Scripts/python.exe web/scripts/export-basemap.py path/to/albania.gpkg

Never reads or writes listings, places, ML inputs or prediction coverage.
"""

import argparse
import json
from pathlib import Path

import geopandas as gpd
import shapely

WEB = Path(__file__).resolve().parents[1]
CONFIG = json.loads((WEB / "lib/basemap.json").read_text(encoding="utf-8"))
LAYERS = {
    "roads": {"gis_osm_roads_free": None},
    "water": {"gis_osm_water_a_free": None, "gis_osm_waterways_free": None},
    "parks": {"gis_osm_landuse_a_free": ["park"]},
}


def export(path: Path) -> None:
    bounds = CONFIG["bounds"]
    box = gpd.GeoSeries([shapely.box(*bounds)], crs=4326).to_crs(32634).iloc[0]
    for name, layers in LAYERS.items():
        tables = []
        for layer, classes in layers.items():
            table = gpd.read_file(path, layer=layer, bbox=tuple(bounds), columns=["osm_id", "fclass"])
            if classes:
                table = table[table.fclass.isin(classes)]
            table = table.to_crs(32634)
            table.geometry = table.geometry.make_valid()
            tables.append(gpd.clip(table, box, keep_geom_type=True).sort_values("osm_id"))
        for metres in [3, 5, 8, 12, 20]:
            features = []
            for table in tables:
                shapes = table.geometry.simplify(metres).to_crs(4326)
                shapes = shapely.transform(
                    shapely.set_precision(shapes.to_numpy(), 1e-6), lambda xy: xy.round(6)
                )
                for kind in sorted(table.fclass.unique()):
                    rows = shapes[(table.fclass == kind).to_numpy()]
                    rows = rows[~shapely.is_empty(rows)]
                    parts = shapely.get_parts(rows)
                    if len(parts) and parts[0].geom_type == "LineString":
                        rows = [shapely.multilinestrings(parts)]
                    for shape in rows:
                        features.append(
                            {
                                "type": "Feature",
                                "properties": {"type": kind},
                                "geometry": shapely.geometry.mapping(shape),
                            }
                        )
            text = (
                json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")) + "\n"
            )
            size = len(text.encode("utf-8"))
            if size < CONFIG["maxBytesPerLayer"]:
                (WEB / "public/map" / f"{name}.geojson").write_text(text, encoding="utf-8", newline="\n")
                print(
                    f"{name}: {size:,} bytes; {metres} m display simplification; all source classes retained"
                )
                break
        else:
            raise ValueError(f"{name} exceeds the existing size limit; no output was written for it")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("geopackage", type=Path)
    export(parser.parse_args().geopackage)
