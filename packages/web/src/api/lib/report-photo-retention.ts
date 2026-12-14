import { createHash } from "node:crypto";
import { inArray, or } from "drizzle-orm";
import { db } from "../database";
import { auditLog, photos } from "../database/schema";
import { deleteObject } from "./s3";

const pinType = "report_photo_retention";
const pinId = (key: string) => "report-photo:" + createHash("sha256").update(key).digest("hex");

/** A shared object may outlive its editable rows because an issued gallery
 * keeps a snapshot. A re-draft therefore pins the object as historical
 * evidence; normal edit/delete actions must never reclaim pinned bytes.
 * These internal markers are not report events and contain no storage URLs. */
export function reportPhotoPins(keys: readonly string[]) {
  return [...new Set(keys)].sort().map(key => {
    const id = pinId(key);
    return {id,entityId:id,entityType:pinType,action:"retained"};
  });
}

/** Called only after detaching rows. Any failed safety check keeps the bytes. */
export async function deleteDetachedPhotoObjects(keys: readonly (string | null)[]) {
  const unique = [...new Set(keys.filter((key):key is string=>!!key))];
  for (let i = 0; i < unique.length; i += 50) {
    const block = unique.slice(i, i + 50);
    try {
      const [pins, refs] = await db.transaction(async tx => Promise.all([
        tx.select({id:auditLog.id}).from(auditLog).where(inArray(auditLog.id,block.map(pinId))),
        tx.select({key:photos.storageKey,thumb:photos.thumbKey}).from(photos)
          .where(or(inArray(photos.storageKey,block),inArray(photos.thumbKey,block))),
      ]), {isolationLevel:"repeatable read",accessMode:"read only"});
      const retained = new Set(pins.map(p => p.id));
      const used = new Set(refs.flatMap(p=>[p.key,p.thumb]));
      for (let j = 0; j < block.length; j += 10) {
        await Promise.all(block.slice(j,j+10)
          .filter(key=>!retained.has(pinId(key))&&!used.has(key)).map(key=>deleteObject(key)));
      }
    } catch {
      console.warn("REPORT_PHOTO_CLEANUP_SKIPPED",{count:block.length});
    }
  }
}
