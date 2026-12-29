"""Display-only export, using synthetic OpenStreetMap fixtures, never the ML pipeline."""

import importlib.util
import json

import geopandas as gpd
from shapely.geometry import LineString, Point, box, shape

spec = importlib.util.spec_from_file_location("map_detail", "web/scripts/export-map-detail.py")
detail = importlib.util.module_from_spec(spec)
spec.loader.exec_module(detail)


def sample(path, layer, rows):
    gpd.GeoDataFrame(rows, crs=4326).to_file(path, layer=layer, driver="GPKG")


def test_export_retains_source_names_and_geometry_without_touching_other_files(tmp_path):
    source = tmp_path / "source.gpkg"
    sample(
        source,
        "gis_osm_roads_free",
        [
            {
                "osm_id": "1",
                "fclass": "primary",
                "name": "Rrugë provë",
                "geometry": LineString([(19.80, 41.32), (19.81, 41.325), (19.82, 41.32)]),
            }
        ],
    )
    sample(
        source,
        "gis_osm_places_free",
        [{"osm_id": "2", "fclass": "suburb", "name": "Lagje provë", "geometry": Point(19.81, 41.32)}],
    )
    sample(
        source,
        "gis_osm_buildings_a_free",
        [
            {
                "osm_id": "3",
                "fclass": "building",
                "name": None,
                "geometry": box(19.81, 41.32, 19.8103, 41.3203),
            }
        ],
    )
    original = source.read_bytes()
    sentinel = tmp_path / "places.parquet"
    sentinel.write_bytes(b"must remain untouched")
    output = tmp_path / "display"
    result = detail.export(source, output)
    labels = json.loads((output / "labels.geojson").read_text(encoding="utf-8"))["features"]
    assert [label["properties"]["name"] for label in labels] == ["Lagje provë"]
    roads = json.loads((output / "road-labels.geojson").read_text(encoding="utf-8"))["features"]
    assert roads[0]["properties"]["name"] == "Rrugë provë"
    features = [
        feature
        for tile in result["tiles"]
        for feature in json.loads((output / tile["file"]).read_text(encoding="utf-8"))["features"]
    ]
    assert {f["properties"]["kind"] for f in features} == {"road", "building"}
    assert all(shape(f["geometry"]).covered_by(box(*detail.CONFIG["bounds"])) for f in features)
    assert "gis_osm_pois_free" in result["missingLayers"]
    assert source.read_bytes() == original
    assert sentinel.read_bytes() == b"must remain untouched"
    first = {p.name: p.read_bytes() for p in output.iterdir()}
    detail.export(source, output)
    assert first == {p.name: p.read_bytes() for p in output.iterdir()}


def test_tiles_split_to_keep_the_existing_file_budget_without_dropping_buildings(tmp_path):
    source = tmp_path / "source.gpkg"
    sample(
        source,
        "gis_osm_roads_free",
        [
            {
                "osm_id": "1",
                "fclass": "residential",
                "name": None,
                "geometry": LineString([(19.78, 41.30), (19.85, 41.35)]),
            }
        ],
    )
    sample(
        source,
        "gis_osm_buildings_a_free",
        [
            {
                "osm_id": str(i),
                "fclass": "building",
                "name": None,
                "geometry": box(
                    19.78 + i % 10 * 0.006,
                    41.30 + i // 10 * 0.004,
                    19.781 + i % 10 * 0.006,
                    41.301 + i // 10 * 0.004,
                ),
            }
            for i in range(100)
        ],
    )
    output = tmp_path / "display"
    result = detail.export(source, output, {**detail.CONFIG, "maxBytesPerLayer": 5_000})
    assert result["counts"]["building"] == 100
    assert len(result["tiles"]) > 1
    assert all(p.stat().st_size < 5_000 for p in output.iterdir())
    footprints = [
        f
        for tile in result["tiles"]
        for f in json.loads((output / tile["file"]).read_text())["features"]
        if f["properties"]["kind"] == "building"
    ]
    assert len(footprints) >= 100
