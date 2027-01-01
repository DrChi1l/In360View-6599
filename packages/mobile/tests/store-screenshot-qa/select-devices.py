"""Discover a suitable large native iPad and iPhone; create if needed."""
import json
import re
import subprocess
import sys

def simctl_json(*args):
    return json.loads(subprocess.check_output(["xcrun", "simctl", "list", *args, "-j"]))

def compatible(kind, name):
    normalized = name.lower()
    if kind == "ipad":
        return ("ipad" in normalized and (
            bool(re.search(r"13[\s-]*inch", normalized)) or
            "12.9-inch" in normalized or "12.9 inch" in normalized
        ))
    return "iphone" in normalized and ("pro max" in normalized or "plus" in normalized)

def select(kind, devices, runtimes, types, used):
    for runtime in runtimes:
        for device in devices.get(runtime["identifier"], []):
            if device.get("isAvailable", False) and device["udid"] not in used and compatible(kind, device["name"]):
                return device["udid"], device["name"]
    for runtime in runtimes:
        for model in types:
            if not compatible(kind, model["name"]):
                continue
            create = subprocess.run(["xcrun", "simctl", "create", "In360View screenshot QA " + kind,
                model["identifier"], runtime["identifier"]], capture_output=True, text=True)
            udid = create.stdout.strip()
            if create.returncode == 0 and re.fullmatch(r"[0-9A-Fa-f-]{36}", udid):
                return udid, model["name"]
    raise RuntimeError("No compatible available iOS simulator for " + kind + ".")

def main():
    runtimes = [r for r in simctl_json("runtimes")["runtimes"] if r.get("isAvailable") and ".iOS-" in r["identifier"]]
    runtimes.sort(key=lambda r: tuple(int(n) for n in re.findall(r"\d+",r["version"])),reverse=True)
    devices = simctl_json("devices")["devices"]
    types = simctl_json("devicetypes")["devicetypes"]
    used = set()
    for kind in ("ipad", "iphone"):
        try:
            udid, name = select(kind,devices,runtimes,types,used)
        except RuntimeError:
            print("No compatible simulator for " + kind + ".", file=sys.stderr)
            continue
        used.add(udid)
        print(kind,udid,name.replace("|"," "),sep="|")
    if not used:
        raise SystemExit("No compatible simulator available.")

if __name__ == "__main__":
    main()
