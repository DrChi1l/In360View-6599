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
  const copies: {from:string;to:string}[] = [];
  const prefix = `${old.userId}/properties/${old.propertyId}/reports/${id}/`;
  const photos = source.photos.map(photo => {
    const stem = prefix + newId("ph");
    const cover = photo.clientId === "mid-term-cover";
    if (photo.propertyId !== old.propertyId || photo.reportId !== old.id) throw Error("Evidence does not belong to this report.");
    const destination = (from: string, tag: string) => {
      const ext = (from.match(/\.(jpg|jpeg|png|webp)$/i)?.[1] ?? "jpg").toLowerCase().replace("jpeg","jpg");
      const to = stem + tag + "." + ext;
      copies.push({from,to});
      return to;
    };
    return {
      ...photo, id: newId("pho"), reportId:id, createdAt:now, clientId:cover?"mid-term-cover":null,
      roomId:useId(roomIds,photo.roomId), itemId:useId(itemIds,photo.itemId),
      meterId:useId(meterIds,photo.meterId), keyId:useId(keyIds,photo.keyId), alarmId:useId(alarmIds,photo.alarmId),
      storageKey:destination(photo.storageKey,""),
      thumbKey:photo.thumbKey?destination(photo.thumbKey,"_thumb"):null,
    };
  });
  return {report,rooms,items,meters,keys,alarms,photos,copies};
}
