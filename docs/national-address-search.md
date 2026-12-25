# Great Britain postcode-to-street expansion

This extends the existing picker, not postcode verification. The app and website both use the same server endpoint. For a covered current postcode it returns selectable linked street names immediately, and customers add the house name/number, flat and town if needed. There are no premise numbers, household details, UPRNs or coordinates in the shipped index. The existing pilot is a fallback for any code not in the new snapshot, followed by the existing optional map lookup and manual entry. Do not present linked roads as postal addresses: an access road may differ from the postal street. No postcode validation blocks a booking.

## Build and provenance

Use the existing [ONS UPRN Directory](https://www.ons.gov.uk/methodology/geography/geographicalproducts/nationalstatisticsaddressproducts), [OS Open Linked Identifiers](https://www.ordnancesurvey.co.uk/products/os-open-linked-identifiers) and [OS Open Roads](https://www.ordnancesurvey.co.uk/products/open-roads) join from the regional pilot. Join `PCDS → UPRN → access RoadLink TOID → Road TOID → name1`; restrict to current [Code-Point Open](https://www.ordnancesurvey.co.uk/products/code-point-open) codes. Dedupe the names for each exact postcode. Sources in this snapshot: ONSUD September 2026 Epoch 128, OS Open Linked Identifiers November 2026 Epoch 56, OS Open Roads October 2026, and Code-Point Open October 2026. Source versions and archive checksums are pinned by the build workflow.

Each postcode area is independently compressed. The web build verifies all shards and the aggregate count, then includes them in the server bundle. A lookup opens one area only; up to 12 recently used areas are cached in memory. Nothing is bundled in the native mobile client. No live provider call or fee applies for a covered postcode. Keep manual entry available for misses and slow external lookups. Northern Ireland is not in ONSUD or Code-Point Open, and commercial use of ONS's BT postcode data requires a separate Land & Property Services licence; do not mix restricted data into this release. Existing optional open map search is unchanged there.

Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data © Royal Mail copyright and database right 2026. Contains GeoPlace data © Local Government Information House Limited copyright and database right 2026. Source: Office for National Statistics licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). For the optional fallback see [OpenStreetMap attribution](https://www.openstreetmap.org/copyright).

## Quality gates

Measure the covered count against the same Code-Point Open snapshot rather than claiming all postcodes. Check that English, Welsh and Scottish public landmarks return plausible editable choices, plus rural postcodes and flats. Measure uncached and repeat latency. A BT postcode or a valid unrepresented GB code is a fallback, never a fabricated street. Confirm production and existing app clients against their ordinary Search UI only after approval; no real booking or tenant details are needed for these tests.

### Gap-only extension (draft)

For postcodes without an existing indexed street, optionally join `PCDS → UPRN → USRN → named Road TOID → name1` using additional OS Open Linked Identifiers tables 11 and 10. Keep every existing result unchanged. The independently measured union covers 1,647,456 of 1,749,385 current Great Britain postcodes (94.17%), adding 94,578 without inferring numbers or borrowing adjacent postcodes. Remains a postcode-to-street index, not a postal address file. Northern Ireland treatment does not change.
