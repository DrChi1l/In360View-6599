"""Local fixture-only safety tests; never generate or deliver app screenshots."""
import importlib.util
import json
from pathlib import Path
import struct
import tempfile
import unittest
import zlib
from unittest.mock import patch

ROOT = Path(__file__).parent
def load(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

screens = load("screens", "export-screens.py")
devices = load("devices", "select-devices.py")

def chunk(name, data):
    return struct.pack(">I",len(data))+name+data+struct.pack(">I",zlib.crc32(name+data)&0xffffffff)
def fixture_png(dimensions=(2064,2752)):
    width,height=dimensions
    pixel_rows = (b"\x00" + b"\x00" * (width * 3)) * height
    return (screens.SIGNATURE + chunk(b"IHDR", struct.pack(">IIBBBBB",width,height,8,2,0,0,0))
            + chunk(b"tEXt",b"fixture metadata\x00not an app screen")
            + chunk(b"IDAT",zlib.compress(pixel_rows)) + chunk(b"IEND",b""))

class ExportSafety(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root=Path(self.tmp.name)
        self.source=self.root/"raw"
        self.source.mkdir()
        self.out=self.root/"approved"
        self.png=fixture_png()
    def tearDown(self):
        self.tmp.cleanup()
    def save(self, names, *, failed=False, fixture_verified=True):
        attachments=[]
        for i,name in enumerate(names):
            filename=f"fixture-{i}.png"
            (self.source/filename).write_bytes(self.png)
            attachments.append({
                "suggestedHumanReadableName":f"in360view-{name}_0_11111111-2222-3333-4444-555555555555.png",
                "exportedFileName":filename,
                "isAssociatedWithFailure":failed,
            })
        if fixture_verified:
            attachments.append({"suggestedHumanReadableName":"in360view-checkpoint-12-fixture-verified.txt"})
        # Automatic failure/credential shot must never leave raw output.
        (self.source/"raw-auto.png").write_bytes(self.png)
        attachments.append({
            "suggestedHumanReadableName":"Screenshot",
            "exportedFileName":"raw-auto.png",
            "isAssociatedWithFailure":False,
        })
        (self.source/"manifest.json").write_text(json.dumps([{
            "testIdentifier":"AppStoreScreenshotQA.StoreScreenshotTests/testCaptureStoreScreens()",
            "attachments":attachments
        }]))
        return attachments
    def test_export_only_three_named_native_pngs_strip_metadata(self):
        self.save(screens.NAMES)
        screens.export(self.source,self.out,"ipad")
        self.assertEqual(sorted(p.name for p in self.out.iterdir()),sorted(f"ipad-{n}.png" for n in screens.NAMES))
        output=(self.out/"ipad-02-dashboard.png").read_bytes()
        self.assertNotIn(b"not an app screen",output)
        self.assertIn(chunk(b"IDAT",zlib.compress((b"\x00"+b"\x00"*(2064*3))*2752)),output)
    def test_reject_duplicates(self):
        self.save([*screens.NAMES,"02-dashboard"])
        with self.assertRaises(ValueError): screens.export(self.source,self.out,"ipad")
        self.assertFalse(self.out.exists())
    def test_partial_requires_fixture_checkpoint(self):
        self.save(["03-properties"],fixture_verified=False)
        with self.assertRaises(ValueError): screens.export(self.source,self.out,"ipad",allow_partial=True)
        self.assertFalse(self.out.exists())
    def test_partial_properties_allowed_before_dashboard(self):
        self.save(["03-properties"])
        screens.export(self.source,self.out,"ipad",allow_partial=True)
        self.assertEqual([p.name for p in self.out.iterdir()],["ipad-03-properties.png"])
    def test_partial_dashboard_allowed_when_fixture_verified(self):
        self.save(["02-dashboard"])
        screens.export(self.source,self.out,"ipad",allow_partial=True)
        self.assertEqual(len(list(self.out.iterdir())),1)
    def test_failed_auto_screenshot_not_exported(self):
        self.save(screens.NAMES,failed=True)
        with self.assertRaises(ValueError): screens.export(self.source,self.out,"ipad",allow_partial=True)
    def test_missing_dimensions_or_traversal_rejected(self):
        att=self.save(screens.NAMES)
        (self.source/"fixture-0.png").write_bytes(fixture_png((2,2)))
        with self.assertRaises(ValueError): screens.export(self.source,self.out,"ipad")
        att[0]["exportedFileName"]="../escape.png"
        (self.source/"manifest.json").write_text(json.dumps([{"testIdentifier":"StoreScreenshotTests/testCaptureStoreScreens()","attachments":att}]))
        with self.assertRaises(ValueError): screens.export(self.source,self.out,"ipad")
    def test_checkpoints_emit_only_allowlisted_names(self):
        entries = self.save(screens.NAMES)
        entries.extend([
            {"suggestedHumanReadableName":"in360view-checkpoint-03-email-entered_0_11111111-2222-3333-4444-555555555555.txt"},
            {"suggestedHumanReadableName":"in360view-checkpoint-12-fixture-verified.txt"},
            {"suggestedHumanReadableName":"in360view-checkpoint-PRIVATE-USER-VALUE.txt"},
        ])
        (self.source/"manifest.json").write_text(json.dumps([{
            "testIdentifier":"AppStoreScreenshotQA.StoreScreenshotTests/testCaptureStoreScreens()",
            "attachments":entries
        }]))
        self.assertEqual(screens.checkpoints(self.source),["03-email-entered","12-fixture-verified"])
    def test_corrupted_png_rejected(self):
        sample=self.source/"image.png"
        sample.write_bytes(self.png[:-2])
        with self.assertRaises(ValueError): screens.image_bytes(sample,"ipad")

class DeviceDiscovery(unittest.TestCase):
    def test_flexible_models(self):
        self.assertTrue(devices.compatible("ipad","iPad Pro 13-inch (M6)"))
        self.assertTrue(devices.compatible("ipad","iPad Pro (12.9-inch) (5th generation)"))
        self.assertTrue(devices.compatible("ipad","iPad Air 13-inch (M4)"))
        self.assertFalse(devices.compatible("ipad","iPad Pro 11-inch"))
        self.assertTrue(devices.compatible("iphone","iPhone 27 Pro Max"))
        self.assertTrue(devices.compatible("iphone","iPhone 16 Plus"))
        self.assertFalse(devices.compatible("iphone","iPhone 17"))
    def test_skip_unavailable_and_create_if_missing(self):
        runtime=[{"identifier":"com.apple.CoreSimulator.SimRuntime.iOS-26-2"}]
        groups={runtime[0]["identifier"]:[{"name":"iPad Pro 13-inch","udid":"not-enabled","isAvailable":False}]}
        model=[{"name":"iPad Air 13-inch","identifier":"com.apple.CoreSimulator.SimDeviceType.fixture"}]
        with patch.object(devices.subprocess,"run") as run:
            run.return_value.returncode=0
            run.return_value.stdout="11111111-2222-3333-4444-555555555555\n"
            result=devices.select("ipad",groups,runtime,model,set())
            self.assertEqual(result,("11111111-2222-3333-4444-555555555555","iPad Air 13-inch"))
    def test_use_existing_large_available_device(self):
        runtime=[{"identifier":"com.apple.CoreSimulator.SimRuntime.iOS-26-2"}]
        groups={runtime[0]["identifier"]:[{"name":"iPhone 18 Pro Max","udid":"existing","isAvailable":True}]}
        self.assertEqual(devices.select("iphone",groups,runtime,[],set()),("existing","iPhone 18 Pro Max"))

if __name__=="__main__":
    unittest.main()
