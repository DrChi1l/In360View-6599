import { ORPCError } from "@orpc/server";
import { PNG } from "pngjs";

/** Bound dimensions before decoding and normalise every uploaded PNG. */
export function cleanLogoPng(encoded: string) {
  try {
    if (encoded.length > 2_400_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error("Invalid base64");
    const bytes = Buffer.from(encoded, "base64");
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
      bytes.readUInt32BE(16) < 1 || bytes.readUInt32BE(20) < 1 ||
      bytes.readUInt32BE(16) > 640 || bytes.readUInt32BE(20) > 640) throw new Error("Invalid PNG dimensions");
    return PNG.sync.write(PNG.sync.read(bytes));
  } catch {
    throw new ORPCError("BAD_REQUEST", { message: "Choose a valid PNG or JPEG logo and try again." });
  }
}
