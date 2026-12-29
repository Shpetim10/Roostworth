"""The places and map layers, built from a tiny made-up map."""

import json

import geopandas as gpd
import pyarrow as pa
import pyarrow.parquet as pq
import pytest
from shapely.geometry import LineString, Point, box, shape

from ml import load

# Two made-up Tirana flats and one far away, which must not widen the box.
FLATS = [(19.80, 41.32, True), (19.84, 41.34, True), (21.00, 42.00, False)]
TYPES = {"cafe", "restaurant", "bar or nightclub", "bus stop", "park", "tourist sight"}
METRE = 1 / 111_000  # about one metre north, in degrees


def at(metres_north=0.0, lon=19.82, lat=41.33):
    return Point(lon, lat + metres_north * METRE)


def square(lon, lat, side=0.001):
    return box(lon, lat, lon + side, lat + side)


def row(number, fclass, geometry, name=None):
    return {"osm_id": str(number), "fclass": fclass, "name": name, "geometry": geometry}


def sample_layers():
    """Every layer the loader reads, holding only made-up shapes."""
    points = [
        row(1, "cafe", at(), "Made Up Cafe"),
        row(2, "cafe", at(5), "made up cafe "),  # the same cafe, stored twice
        row(3, "cafe", at(200), "Made Up Cafe"),  # another branch
        row(4, "restaurant", at(1000)),
        row(5, "restaurant", at(1000)),  # an exact copy without a name
        row(6, "restaurant", at(1006)),  # a neighbour without a name
        row(7, "park", square(19.825, 41.325).centroid, "Made Up Park"),  # also stored as an area
        row(8, "pub", at(300)),
        row(9, "nightclub", at(400)),
        row(10, "museum", square(19.83, 41.33).centroid),  # also stored as an area
        row(11, "attraction", square(19.835, 41.335).centroid, "Made Up Animal"),  # inside the zoo
        row(12, "bakery", at(500)),  # not one of the types
        row(13, "cafe", at(lat=41.34 + 900 * METRE, lon=19.82)),  # inside the margin
        row(14, "cafe", at(lat=41.34 + 1100 * METRE, lon=19.82)),  # outside the box
    ]
    areas = [
        row(101, "park", square(19.825, 41.325), "Made Up Park"),
        row(102, "museum", square(19.83, 41.33), "Made Up Museum"),
        row(103, "zoo", square(19.835, 41.335), "Made Up Zoo"),
    ]
    stops = [row(201, "bus_stop", at(600), "Made Up Stop"), row(202, "bus_stop", at(625), "Made Up Stop")]
    roads = [
        row(301, "primary", LineString([(19.70, 41.33), (19.95, 41.33)])),  # leaves the box
        row(302, "footway", LineString([(19.81, 41.32), (19.811, 41.321)])),
        row(303, "footway", LineString([(19.82, 41.32), (19.821, 41.321)])),
        row(304, "residential", LineString([(19.81, 41.33), (19.812, 41.332)])),
    ]
    landuse = [row(401, "park", square(19.825, 41.325)), row(402, "forest", square(19.81, 41.33))]
    return {
        "gis_osm_pois_free": points,
        "gis_osm_pois_a_free": areas,
        "gis_osm_transport_free": stops,
        "gis_osm_roads_free": roads,
        "gis_osm_water_a_free": [row(501, "water", square(19.815, 41.335))],
        "gis_osm_waterways_free": [row(601, "river", LineString([(19.80, 41.33), (19.83, 41.34)]))],
        "gis_osm_landuse_a_free": landuse,
    }


@pytest.fixture
def root(tmp_path):
    listings = tmp_path / load.LISTINGS
    listings.parent.mkdir(parents=True)
    lon, lat, tirana = zip(*FLATS, strict=True)
    pq.write_table(pa.table({"longitude": lon, "latitude": lat, "is_tirana": tirana}), listings)
    path = tmp_path / "downloads/osm/made-up.gpkg"
    path.parent.mkdir(parents=True)
    for layer, rows in sample_layers().items():
        gpd.GeoDataFrame(rows, crs="EPSG:4326").to_file(path, layer=layer, driver="GPKG")
    return tmp_path


def places_of(root):
    return pq.read_table(root / load.PLACES).to_pylist()


def layer_of(root, name):
    return json.loads((root / load.MAP_LAYERS / f"{name}.geojson").read_text(encoding="utf-8"))


def test_box_is_one_kilometre_around_the_tirana_flats(root):
    west, south, east, north = load.build_map(root)["box"]
    assert 19.78 < west < 19.80 - 900 * METRE and 19.84 + 900 * METRE < east < 19.86
    assert 41.30 < south < 41.32 - 900 * METRE and 41.34 + 900 * METRE < north < 41.36


def test_every_place_is_inside_the_box_and_of_a_known_type(root):
    west, south, east, north = load.build_map(root)["box"]
    places = places_of(root)
    assert {place["type"] for place in places} == TYPES
    assert all(west <= p["longitude"] <= east and south <= p["latitude"] <= north for p in places)


def test_the_same_place_counts_once(root):
    counts = load.build_map(root)["places"]
    assert counts == {
        "cafe": 3,  # one stored twice, another branch, one in the margin
        "restaurant": 2,  # the copy counts once, the neighbour is its own place
        "bar or nightclub": 2,
        "bus stop": 2,  # 25 m apart, as on two sides of a road
        "park": 1,  # point and area
        "tourist sight": 2,  # the museum once and the zoo, without its animal
    }


def test_the_point_of_an_area_is_inside_it(root):
    load.build_map(root)
    park = [p for p in places_of(root) if p["type"] == "park"]
    assert square(19.825, 41.325).contains(Point(park[0]["longitude"], park[0]["latitude"]))


@pytest.mark.parametrize("name", ["roads", "water", "parks"])
def test_each_geojson_file_is_valid_and_small(root, name):
    west, south, east, north = load.build_map(root)["box"]
    assert (root / load.MAP_LAYERS / f"{name}.geojson").stat().st_size < 3_000_000
    layer = layer_of(root, name)
    assert layer["type"] == "FeatureCollection" and layer["features"]
    for feature in layer["features"]:
        assert feature["type"] == "Feature" and set(feature["properties"]) == {"type"}
        geometry = shape(feature["geometry"])
        assert geometry.is_valid and not geometry.is_empty
        assert box(west, south, east, north).buffer(1e-5).covers(geometry)  # degrees, so cut to the box


def test_layers_hold_their_own_classes(root):
    load.build_map(root)
    assert [f["properties"]["type"] for f in layer_of(root, "roads")["features"]] == [
        "footway",
        "primary",
        "residential",
    ]
    assert [f["properties"]["type"] for f in layer_of(root, "water")["features"]] == ["water", "river"]
    assert [f["properties"]["type"] for f in layer_of(root, "parks")["features"]] == ["park"]


def test_smallest_road_types_are_dropped_first(root, monkeypatch):
    load.build_map(root)
    # The exporter limits serialized text, before Windows translates LF to CRLF on disk.
    full = len((root / load.MAP_LAYERS / "roads.geojson").read_text(encoding="utf-8"))
    monkeypatch.setattr(load, "MAP_BYTES", full)  # the file has to be smaller than this
    assert load.build_map(root)["dropped_roads"] == ["footway"]
    kept = [f["properties"]["type"] for f in layer_of(root, "roads")["features"]]
    assert kept == ["primary", "residential"]


def test_file_that_cannot_fit_is_refused(root, monkeypatch):
    monkeypatch.setattr(load, "MAP_BYTES", 10)
    with pytest.raises(ValueError, match="nothing left to drop"):
        load.build_map(root)


def test_running_twice_gives_the_same_files(root):
    load.build_map(root)
    paths = [root / load.PLACES, *(root / load.MAP_LAYERS / f"{n}.geojson" for n in load.GEOJSON_LAYERS)]
    first = [path.read_bytes() for path in paths]
    load.build_map(root)
    assert [path.read_bytes() for path in paths] == first
