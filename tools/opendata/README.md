# Open-data ingestion (Chinatown layers)

Builds the compact game-frame JSON layers in `public/data/open/`. Frame, window and file format
are described at the top of `public/data/open/SOURCES.md`.

- `lib/frame.py`: game frame (x = metres west, z = metres north, origin 1.28098, 103.84452) and window.
- `lib/svy.py`: SVY21 (EPSG:3414) to WGS84 for LTA DataMall shapefiles.
- `dgs_download.sh <datasetId> <file>`: data.gov.sg initiate/poll download, no key. Unkeyed calls are
  rate limited (a few per 10 s); the script waits and retries. Ids for this batch are in `datasets.txt`.
- `build_extra_layers.py <raw> <out>`: the December 2026 batch (census, hawker centres, heritage
  sites, civic points, historic district core, cycling paths, ERP gantry, detector loops, climate
  normals, GEDTM30 terrain grid, Chinese street names, eating establishments).

Raw layout: `<raw>/dgs2/` (data.gov.sg files), `<raw>/dm3/x/<Name>/` (unzipped DataMall static
zips from https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/<Name>.zip),
`<raw>/osm2/` (Overpass: `osm_street_names.json`, `osm_buildings_2026-12-05.json`),
`<raw>/gedtm30/` (the GEDTM30 window read from the OpenGeoHub COG), `<raw>/dgs/sla_natmap_line.geojson`.
Python needs shapely, pyshp and pyproj. Requests use the User-Agent `zouba-build/1.0`.

The first batch (trees, LTA furniture and markings, URA MP2025 layers, HDB, NLB, OSM extras) was
built by an earlier script with the same conventions that was not committed.
