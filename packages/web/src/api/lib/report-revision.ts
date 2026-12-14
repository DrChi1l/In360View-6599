import type * as schema from "../database/schema";
import { newId, newReference } from "./ids";

type Rows = {
  report: typeof schema.reports.$inferSelect;
  rooms: (typeof schema.rooms.$inferSelect)[];
  items: (typeof schema.items.$inferSelect)[];
  meters: (typeof schema.meterReadings.$inferSelect)[];
  keys: (typeof schema.keySets.$inferSelect)[];
  alarms: (typeof schema.alarmChecks.$inferSelect)[];
  photos: (typeof schema.photos.$inferSelect)[];
};

export const reportRevisionType = "report_revision";

export function canRedraftReport(report: Pick<Rows["report"], "status" | "lockedAt">, hasSignature: boolean, hasTenantReview: boolean) {
  return !!report.lockedAt || report.status !== "draft" || hasSignature || hasTenantReview;
}

/** Build a detached, unsigned report. Never copy a PDF, signature, link, gallery, or delivery record. */
export function planReportRevision(source: Rows, id: string, now = new Date()) {
  const old = source.report;
  const report = {
    ...old,
    id, status: "draft" as const, reference: newReference(old.type), completedAt: null, lockedAt: null,
    pdfKey: null, pdfGeneratedAt: null, createdAt: now, updatedAt: now,
  };

  const copyRows = <T extends {id: string; reportId: string; createdAt: Date}>(rows: T[], prefix: string) =>
    rows.map(row => ({ ...row, id: newId(prefix), reportId: id, createdAt: now }));
  const rooms = copyRows(source.rooms, "rm").map(row => ({ ...row, updatedAt: now }));
  const mapped = <T extends {id: string}>(original: T[], revised: {id: string}[]) =>
    new Map(original.map((row, i) => [row.id, revised[i]!.id]));
  const roomIds = mapped(source.rooms, rooms);
  const useId = (map: Map<string,string>, original: string | null) => {
    if (original === null) return null;
    const value = map.get(original);
    if (!value) throw Error("Evidence is linked to a missing report entry.");
    return value;
  };
  const items = copyRows(source.items,"itm").map(row => ({ ...row, roomId: useId(roomIds,row.roomId)!, updatedAt: now }));
  const meters = copyRows(source.meters,"mtr"), keys = copyRows(source.keys,"key"), alarms = copyRows(source.alarms,"alm");
  const itemIds = mapped(source.items,items), meterIds = mapped(source.meters,meters), keyIds = mapped(source.keys,keys), alarmIds = mapped(source.alarms,alarms);
  const photoKeys = new Set<string>();
  const ownerPrefix = old.userId + "/";
  const propertiesPrefix = ownerPrefix + "properties/";
  const propertyPrefix = propertiesPrefix + old.propertyId + "/reports/";
  const photos = source.photos.map(photo => {
    const cover = photo.clientId === "mid-term-cover";
    if (photo.propertyId !== old.propertyId || photo.reportId !== old.id) throw Error("Evidence does not belong to this report.");
    const remember = (key: string) => {
      // Older server-owned keys can use a legacy layout, but must still belong
      // to the same account. Current-format keys must also match the property.
      if (!key.startsWith(ownerPrefix) || (key.startsWith(propertiesPrefix) && !key.startsWith(propertyPrefix))
        || key.split("/").some(part => !part || part === "." || part === "..") || /[\\?#]/.test(key)) {
        throw Error("Evidence does not belong to this report.");
      }
      photoKeys.add(key);
    };
    remember(photo.storageKey);
    if (photo.thumbKey) remember(photo.thumbKey);
    return {
      ...photo, id: newId("pho"), reportId:id, createdAt:now, clientId:cover?"mid-term-cover":null,
      roomId:useId(roomIds,photo.roomId), itemId:useId(itemIds,photo.itemId),
      meterId:useId(meterIds,photo.meterId), keyId:useId(keyIds,photo.keyId), alarmId:useId(alarmIds,photo.alarmId),
    };
  });
  return {report,rooms,items,meters,keys,alarms,photos,photoKeys:[...photoKeys].sort()};
}
