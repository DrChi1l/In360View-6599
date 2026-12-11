import { GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { ORPCError } from "@orpc/server";
import { PNG } from "pngjs";
import { putObject, s3 } from "./s3";

export const PROFILE_PHOTO_LIMIT = 600_000;
const PNG_SIGNATURE = Buffer.from("89504e470d0a1a0a", "hex");

export function profilePhotoKey(userId: string) {
  return `private-profile-photos/${userId}/photo.png`;
}

/** Decode and re-encode a small square PNG, discarding original metadata. */
export function cleanProfilePhoto(encoded: string) {
  try {
    if (encoded.length > PROFILE_PHOTO_LIMIT || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw Error();
    const bytes = Buffer.from(encoded, "base64");
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE) ||
      bytes.toString("ascii", 12, 16) !== "IHDR" || bytes.readUInt32BE(8) !== 13 ||
      bytes.readUInt32BE(16) !== 320 || bytes.readUInt32BE(20) !== 320) throw Error();
    const png = PNG.sync.write(PNG.sync.read(bytes));
    if (png.length > 450_000) throw Error();
    return png;
  } catch {
    throw new ORPCError("BAD_REQUEST", { message: "Choose another image and try again." });
  }
}

export async function readProfilePhoto(userId: string) {
  try {
    const object = await s3.send(new GetObjectCommand({
      Bucket: process.env.S3_BUCKET, Key: profilePhotoKey(userId), Range: "bytes=0-450000",
    }));
    if (!object.Body) throw Error("Missing image");
    const bytes = await object.Body.transformToByteArray();
    if (!bytes.length || bytes.length > 450_000) throw Error("Invalid image size");
    return Buffer.from(bytes).toString("base64");
  } catch (error) {
    if (error instanceof Error && ["NoSuchKey", "NotFound"].includes(error.name)) return null;
    throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Your profile photo couldn’t be loaded. Try again." });
  }
}

export async function writeProfilePhoto(userId: string, encoded: string) {
  const clean = cleanProfilePhoto(encoded);
  await putObject(profilePhotoKey(userId), clean, "image/png");
  return clean.toString("base64");
}

export async function removeProfilePhoto(userId: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: profilePhotoKey(userId) }));
}
