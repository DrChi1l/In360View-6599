"""Generate area-sharded postcode street suggestions from pinned ONS/OS open data."""
import argparse
import base64
import collections
import csv
import gzip
import io
import json
import pathlib
import re
import struct
import subprocess
import sys
import zipfile

CODE = re.compile(r"^(?:GIR|[A-Z]{1,2}[0-9][A-Z0-9]?) [0-9][ABD-HJLNP-UW-Z]{2}$")
AREA = re.compile(r"^[A-Z]+")


def source_codes(inputs, target):
    count = 0
    with zipfile.ZipFile(inputs) as z, target.open("w", encoding="ascii") as out:
        for name in sorted(z.namelist()):
            if not re.fullmatch(r"Data/CSV/[a-z]+\.csv", name, re.IGNORECASE):
                continue
            with z.open(name) as stream:
                for row in csv.reader(io.TextIOWrapper(stream, encoding="utf-8-sig")):
                    if not row:
                        continue
                    pc = row[0].strip()
                    if CODE.fullmatch(pc) and not pc.startswith(("BT", "GY", "JE", "IM")):
                        print(pc, file=out)
                        count += 1
    return count


def road_names(inputs, target):
    with zipfile.ZipFile(inputs) as z, target.open("w", encoding="utf-8") as out:
        for name in sorted(z.namelist()):
            if not re.fullmatch(r"data/[A-Z]{2}_RoadLink\.dbf", name):
                continue
            with z.open(name) as stream:
                head = stream.read(32)
                n_rows, header_size, row_size = struct.unpack("<IHH", head[4:12])
                fields = {}
                fhead = stream.read(header_size - 32)
                offset = 1
                for n in range(0, len(fhead) - 31, 32):
                    field = fhead[n:n + 32]
                    if field[:1] == b"\r":
                        break
                    label, width = field[:11].split(b"\0")[0].lower(), field[16]
                    fields[label] = (offset, width)
                    offset += width
                a, aw = fields[b"nametoid"]
                b, bw = fields[b"name1"]
                for _ in range(0, n_rows, 4096):
                    batch = stream.read(4096 * row_size)
                    for idx in range(0, len(batch) - row_size + 1, row_size):
                        if batch[idx] == 42:  # deleted DBF row
                            continue
                        toid = batch[idx + a:idx + a + aw].strip()
                        label = batch[idx + b:idx + b + bw].strip()
                        if toid and label:
                            clean = " ".join(label.decode("cp1252", errors="replace").split())
                            if clean:
                                print(toid.decode("ascii"), clean, sep="\t", file=out)


def collect(rows):
    regions = collections.defaultdict(dict)
    for row in rows:
        pc, street = row.rstrip("\n").split("\t", 1)
        area = AREA.match(pc).group()
        regions[area].setdefault(pc, []).append(street)
    return regions


def encode(regions, total, target):
    count = sum(len(rows) for rows in regions.values())
    if count < total * 0.70 or count > total or len(regions) < 100:
        raise RuntimeError(f"Unexpected coverage {count}/{total} across {len(regions)} areas")
    index = {}
    for area, rows in sorted(regions.items()):
        data = {p: sorted(set(names), key=lambda name: (name.casefold(), name))
                for p, names in sorted(rows.items())}
        data = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode()
        index[area] = base64.b64encode(gzip.compress(data, mtime=0, compresslevel=7)).decode()
    target.mkdir(parents=True, exist_ok=True)
    for area, data in index.items():
        (target / f"{area}.json").write_text(json.dumps(data)+"\n", encoding="ascii")
    meta = {"covered": count, "currentGreatBritain": total, "areas": len(index)}
    (target / "coverage.json").write_text(json.dumps(meta, indent=2)+"\n")
    print(json.dumps(meta), flush=True)


def fill_gaps(output, extra):
    """Do not alter choices from the released access-road snapshot."""
    ranges = {}
    baseline = json.loads((output / "coverage.json").read_text())
    for source in output.glob("*.json"):
        if source.name == "coverage.json":
            continue
        ranges[source.stem] = json.loads(gzip.decompress(base64.b64decode(json.loads(source.read_text()))))
    old_count = sum(map(len, ranges.values()))
    if baseline["covered"] != old_count:
        raise RuntimeError("Baseline count mismatch")
    for area, codes in extra.items():
        dest = ranges.setdefault(area, {})
        for postcode, streets in codes.items():
            dest.setdefault(postcode, streets)
    print(f"Added {sum(map(len, ranges.values()))-old_count} postcode gaps", flush=True)
    return ranges


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("inputs", "output"):
        parser.add_argument(name, type=pathlib.Path)
    parser.add_argument("--fill-gaps", action="store_true")
    a = parser.parse_args()
    total = source_codes(a.inputs / "current.zip", a.inputs / "current.tsv")
    print(f"{total} current Great Britain postcodes in Code-Point Open", flush=True)
    road_names(a.inputs / "roads.zip", a.inputs / "roadnames.tsv")
    join = a.inputs / "join"
    subprocess.run(["g++", "-std=c++20", "-O3", "-o", str(join),
                    str(pathlib.Path(__file__).with_name("national-street-join.cpp"))], check=True)
    roads = "road-usrn.zip" if a.fill_gaps else "roadlinks.zip"
    links = "uplinks-usrn.zip" if a.fill_gaps else "uplinks.zip"
    mode = ["--usrn"] if a.fill_gaps else []
    with subprocess.Popen([str(join.resolve()), str(a.inputs / "current.tsv"),
                           str(a.inputs / "roadnames.tsv"), str(a.inputs / "onsud.zip"),
                           str(a.inputs / roads), str(a.inputs / links), *mode],
                          stdout=subprocess.PIPE, text=True, encoding="utf-8") as child:
        result = collect(child.stdout)
        if child.wait():
            sys.exit("Road join failed")
    if a.fill_gaps:
        result = fill_gaps(a.output, result)
    encode(result, total, a.output)
