"""Export ONLY explicitly named successful XCUITest PNGs, without text metadata.

Do not print the manifest, test logs, fixture strings or arbitrary file names.
This is not a mock/template renderer. Critical PNG image bytes are copied
unchanged; optional free-text metadata is omitted.
"""
import json
import pathlib
import re
import struct
import sys
import zlib

NAMES = ("02-dashboard", "03-properties", "05-guru")
CHECKPOINTS = (
    "01-clean-sign-in", "02-email-focus", "03-email-entered", "04-password-focus",
    "05-password-entered", "06-auth-submitted", "07-auth-alert", "08-passcode-skipped",
    "09-dashboard-not-reached", "10-dashboard-reached", "11-properties-opened",
    "12-fixture-verified", "13-images-captured", "14-properties-navigation-started",
    "15-properties-captured", "16-home-opened", "17-dashboard-captured", "18-guru-opened",
)
ALLOWED_DIMENSIONS = {
    "ipad": {(2064, 2752), (2048, 2732)},
    "iphone": {(1320, 2868), (1290, 2796), (1242, 2688), (1206, 2622)},
}
SIGNATURE = b"\x89PNG\r\n\x1a\n"
KNOWN_ANCILLARY = {b"tRNS", b"sRGB", b"iCCP", b"gAMA", b"cHRM", b"pHYs"}
# Names set by our own test. Xcode may insert _<index>_<UUID> before .png.
SUFFIX = re.compile(r"_\d+_[0-9a-fA-F-]{36}(?=\.png$)")

def image_bytes(source, kind):
    raw = source.read_bytes()
    if not raw.startswith(SIGNATURE):
        raise ValueError("Not a PNG.")
    chunks, dimensions = [SIGNATURE], None
    cursor, ended, saw_data = len(SIGNATURE), False, False
    while cursor < len(raw):
        if len(raw) - cursor < 12:
            raise ValueError("Truncated PNG.")
        size, name = struct.unpack_from(">I4s", raw, cursor)
        end = cursor + 12 + size
        if end > len(raw):
            raise ValueError("Truncated PNG chunk.")
        data = raw[cursor + 8:end - 4]
        crc = struct.unpack_from(">I", raw, end - 4)[0]
        if zlib.crc32(name + data) & 0xFFFFFFFF != crc:
            raise ValueError("Invalid PNG checksum.")
        if cursor == len(SIGNATURE) and name != b"IHDR":
            raise ValueError("PNG header missing.")
        if name == b"IHDR":
            if size != 13 or dimensions is not None:
                raise ValueError("Invalid PNG header.")
            dimensions = struct.unpack_from(">II", data)
            if dimensions not in ALLOWED_DIMENSIONS[kind]:
                raise ValueError("Wrong native screenshot dimensions.")
        if name == b"IDAT":
            saw_data = True
        # Keep exact critical PNG bytes, plus standard image presentation
        # metadata. Strip arbitrary text/EXIF/time; never rescale or redraw.
        if name[0] & 32 == 0 or name in KNOWN_ANCILLARY:
            chunks.append(raw[cursor:end])
        cursor = end
        if name == b"IEND":
            ended = True
            break
    if not ended or not dimensions or not saw_data or cursor != len(raw):
        raise ValueError("Incomplete PNG.")
    return b"".join(chunks), dimensions

def export(source, output, kind, allow_partial=False):
    if kind not in ALLOWED_DIMENSIONS:
        raise ValueError("Invalid device slot.")
    source = pathlib.Path(source).resolve()
    output = pathlib.Path(output)
    expected = {f"in360view-{name}.png": name for name in NAMES}
    selected = {}
    for test in json.loads((source / "manifest.json").read_text()):
        identifier = test.get("testIdentifier", "")
        if not isinstance(identifier, str) or not re.search(r"(?:^|[.])StoreScreenshotTests/testCaptureStoreScreens(?:\(\))?$",identifier):
            continue
        for entry in test.get("attachments", []):
            if entry.get("isAssociatedWithFailure") is True:
                continue
            raw_name, exported = entry.get("suggestedHumanReadableName"), entry.get("exportedFileName")
            if not isinstance(raw_name, str) or not isinstance(exported, str):
                continue
            shot = expected.get(SUFFIX.sub("", raw_name))
            if not shot:
                continue
            if shot in selected:
                raise ValueError("Duplicate expected screenshot attachment.")
            file = source / exported
            if pathlib.Path(exported).name != exported or file.is_symlink() or not file.is_file() or file.resolve().parent != source:
                raise ValueError("Invalid attachment file location.")
            selected[shot] = image_bytes(file, kind)
    if not allow_partial and set(selected) != set(NAMES):
        raise ValueError("The complete screenshot set was not captured.")
    # Each explicitly named capture requires the independent fixture checkpoint.
    if "12-fixture-verified" not in checkpoints(source):
        selected = {}
    if not selected:
        raise ValueError("No safely named screenshot attachments found.")
    output.mkdir(parents=True, exist_ok=True)
    for name in NAMES:
        if name not in selected:
            continue
        data, dimensions = selected[name]
        destination = output / f"{kind}-{name}.png"
        # Destination is a fixed allowlisted name in a runner-owned empty folder.
        with destination.open("xb") as file:
            file.write(data)
        print(f"{kind}-{name}.png {dimensions[0]}x{dimensions[1]}")

def checkpoints(source):
    """Report only explicitly allowed checkpoint names; never read attachment text."""
    seen = set()
    for test in json.loads((pathlib.Path(source) / "manifest.json").read_text()):
        identifier = test.get("testIdentifier", "")
        if not isinstance(identifier, str) or not re.search(r"(?:^|[.])StoreScreenshotTests/testCaptureStoreScreens(?:\(\))?$",identifier):
            continue
        for entry in test.get("attachments", []):
            name = entry.get("suggestedHumanReadableName")
            if not isinstance(name, str):
                continue
            normalized = re.sub(r"_\d+_[0-9a-fA-F-]{36}(?=\.txt$|$)", "", name)
            for allowed in CHECKPOINTS:
                if normalized in (f"in360view-checkpoint-{allowed}.txt", f"in360view-checkpoint-{allowed}"):
                    seen.add(allowed)
    return [name for name in CHECKPOINTS if name in seen]

if __name__ == "__main__":
    try:
        args = sys.argv[1:]
        if len(args) == 2 and args[0] == "--checkpoints":
            for checkpoint in checkpoints(args[1]):
                print("Native QA checkpoint: " + checkpoint)
            sys.exit(0)
        partial = args[-1:] == ["--allow-partial"]
        export(*(args[:-1] if partial else args), allow_partial=partial)
    except Exception:
        sys.exit("Screenshot export failed closed. No raw test data was printed.")
