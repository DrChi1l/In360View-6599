"""Build the postcode-to-street preview index from the sources in docs/uk-address-search.md."""
import argparse
import base64
import gzip
import collections
import csv
import io
import json
import struct
from zipfile import ZipFile

PILOT_DISTRICTS = {"HP10","HP11","HP12","HP13","HP14","UB5","UB6","W3","W5","W7","W13"}


def id_pairs(path):
    with ZipFile(path) as archive:
        csv_name = next(name for name in archive.namelist() if name.endswith(".csv"))
        with archive.open(csv_name) as file:
            for row in csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig")):
                yield row["IDENTIFIER_1"], row["IDENTIFIER_2"]


def names_from_dbf(data):
    entries, header_size, row_size = struct.unpack("<IHH", data[4:12])
    pos, offset, fields = 32, 1, {}
    while data[pos] != 13:
        key = data[pos:pos + 11].split(b"\0")[0].lower()
        size = data[pos + 16]
        fields[key] = (offset, size)
        offset += size
        pos += 32

    def get(row, field):
        start, size = fields[field]
        return row[start:start + size].decode("cp1252").strip()

    for i in range(entries):
        row = data[header_size + i * row_size:header_size + (i + 1) * row_size]
        if row[:1] != b"*":
            name, road = get(row, b"name1"), get(row, b"nametoid")
            if road and name:
                yield road, name


def postcode_uprns(path):
    with ZipFile(path) as archive:
        for name in archive.namelist():
            if not name.endswith(("_LN.csv", "_SE.csv")):
                continue
            with archive.open(name) as file:
                for row in csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig")):
                    code = row["PCDS"].strip().upper()
                    if code.split(" ", 1)[0] in PILOT_DISTRICTS:
                        yield row["UPRN"].strip(), code


def build(onsud, address_links, named_links, open_roads):
    uprn_postcodes = dict(postcode_uprns(onsud))
    road_names = {}
    with ZipFile(open_roads) as archive:
        for tile in ("TL", "SP", "TQ", "SU"):
            road_names.update(names_from_dbf(archive.read(f"data/{tile}_RoadLink.dbf")))
    link_names = {link: road_names[road] for link, road in id_pairs(named_links) if road in road_names}
    matches = collections.defaultdict(collections.Counter)
    seen = set()
    for uprn, link in id_pairs(address_links):
        postcode = uprn_postcodes.get(uprn)
        name = link_names.get(link) if postcode else None
        if name and (uprn, name) not in seen:
            seen.add((uprn, name))
            matches[postcode][name] += 1
    if len(matches) < 1000:
        raise RuntimeError("Too few matches to build a plausible postcode street index")
    return {code: sorted(rows)
            for code, rows in sorted(matches.items())}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("onsud", "address_links", "named_links", "open_roads", "output"):
        parser.add_argument(field)
    args = parser.parse_args()
    index = build(args.onsud, args.address_links, args.named_links, args.open_roads)
    with open(args.output, "w", encoding="utf-8") as output:
        data = json.dumps(index, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        json.dump(base64.b64encode(gzip.compress(data, mtime=0)).decode("ascii"), output)
        output.write("\n")
