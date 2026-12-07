# UK address search preview

The booking and property forms offer optional address suggestions; manual entry always works. Exact full-postcode searches in the local pilot data return linked streets and the entered postcode immediately. They do not identify house or flat numbers, and an access street is not guaranteed to be the postal street. Clients select a street, add a building identifier, and confirm the rest of the address. Where there is no local match, Photon can return individual mapped buildings and streets. This is a partial geocoder, not the Royal Mail address file or a postal-address verification service.

## Regional street data

The local pilot covers selected HP, UB and W districts. Each suggested street comes from this join:

1. [ONS UPRN Directory Epoch 128](https://www.data.gov.uk/dataset/f2fdcb83-30ae-4599-beb0-150ed96a6e41/ons-uprn-directory-september-2026-epoch-128), CSV regions SE and LN: select `UPRN` and `PCDS` for the specified postcode districts. The user guide identifies the published postcode version as May 2026.
2. [OS Open Linked Identifiers](https://www.ordnancesurvey.co.uk/products/os-open-linked-identifiers), November 2026 Epoch 56: `BLPU_UPRN_RoadLink_TOID_9` maps the UPRN to its access road link. `RoadLink_TOID_Road_TOID_7` maps the link to a named road ID.
3. [OS Open Roads](https://www.ordnancesurvey.co.uk/products/os-open-roads), October 2026 version, Shapefile tiles SU, TQ, SP and TL: use `name1` for the matched `nameTOID`. Discard rows with no exact ID match or no road name. Group by postcode, deduplicate names, sort by street name, and retain no premises IDs, coordinates or counts in the public dataset. Do not infer missing locations.

Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data © Royal Mail copyright and database right 2026. Contains GeoPlace data © Local Government Information House Limited copyright and database right 2026. Source: Office for National Statistics licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The map fallback uses Photon (komoot) and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Run `python3 packages/web/build-tools/assemble-uk-linked-streets.py ONSUD.zip UPRN-road-links.zip link-road-names.zip OpenRoads-shapefile.zip packages/web/src/api/lib/uk-linked-streets-data.json` to refresh the bundled snapshot. It contains 7,185 postcodes, not an exhaustive list for those districts.

## Release checks

Use dummy data only in preview. Confirm postcode streets and building selections on a mobile layout. Confirm empty, slow or unavailable lookups never prevent manual entry. Review privacy notice, provider usage, and typical residential addresses in the service area before release. Do not switch an open-street pilot to a paid or trial provider.
