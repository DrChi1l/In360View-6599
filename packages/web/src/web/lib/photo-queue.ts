/**
 * Offline-first photo queue.
 *
 * A captured photo is compressed, written to IndexedDB and only then reported
 * as "saved" to the clerk. A background drain loop uploads each entry to
 * storage through a presigned URL and registers it against the report. The
 * queue survives a reload, a lost connection and a closed tab, retries with
 * backoff, and never blocks the UI thread on a network call.
 */

import { client } from "./api";
import type { PreparedImage } from "./images";
import { prepareReportImage, blobHash } from "./report-image";
import { DUPLICATE_PHOTO, exactPhotoMatch, isDuplicatePhoto } from "../../shared/photo-duplicate";
import { supabase } from "./auth";

const DB_NAME = "in360view-photos";
const STORE = "queue";
const DB_VERSION = 1;
const MAX_ATTEMPTS = 8;

export type QueuedPhoto = {
  id: string;
  reportId: string;
  roomId: string | null;
  itemId: string | null;
  meterId?: string | null;
  keyId?: string | null;
  alarmId?: string | null;
  caption: string | null;
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
  size: number;
  createdAt: number;
  captureTime?: string | null;
  sourceHash?: string | null;
  contentHash?: string | null;
  attempts: number;
  nextAttemptAt: number;
  lastError: string | null;
};

export type QueueStatus = {
  pending: number;
  failed: number;
  uploading: string | null;
  online: boolean;
  lastError: string | null;
};

type Listener = (status: QueueStatus) => void;

let dbPromise: Promise<IDBDatabase> | null = null;
const preparing = new Map<string,number>();
export function beginPhotoPreparation(reportId:string,count=1){preparing.set(reportId,(preparing.get(reportId)??0)+count);}
export function endPhotoPreparation(reportId:string){const n=(preparing.get(reportId)??1)-1;if(n>0)preparing.set(reportId,n);else preparing.delete(reportId);}
export async function pendingExportCount(reportId:string){return (preparing.get(reportId)??0)+(await tx<QueuedPhoto[]>("readonly",store=>store.index("reportId").getAll(reportId))).length;}


function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("reportId", "reportId");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {dbPromise=null;reject(request.error ?? new Error("IndexedDB is unavailable."));};
    });
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = run(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error ?? new Error("The photo could not be saved locally. Check available storage."));
        transaction.onerror = () => reject(transaction.error ?? request.error ?? new Error("The photo store could not be written."));
      }),
  );
}

const listeners = new Set<Listener>();
let status: QueueStatus = {
  pending: 0,
  failed: 0,
  uploading: null,
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  lastError: null,
};

function publish(patch: Partial<QueueStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener(status);
}

export function subscribeQueue(listener: Listener) {
  listeners.add(listener);
  listener(status);
  void refreshCounts();
  return () => {
    listeners.delete(listener);
  };
}

export function queueStatus() {
  return status;
}

async function allEntries(): Promise<QueuedPhoto[]> {
  try {
    return await tx<QueuedPhoto[]>("readonly", (store) => store.getAll() as IDBRequest<QueuedPhoto[]>);
  } catch {
    return [];
  }
}

async function refreshCounts() {
  const entries = await allEntries();
  publish({
    pending: entries.filter((e) => e.attempts < MAX_ATTEMPTS).length,
    failed: entries.filter((e) => e.attempts >= MAX_ATTEMPTS).length,
  });
}

/** Photos still waiting to upload for one report, newest first. */
export async function pendingFor(
  reportId: string,
  roomId?: string | null,
  itemId?: string | null,
  link: { meterId?: string | null; keyId?: string | null; alarmId?: string | null } = {},
) {
  const entries = await tx<QueuedPhoto[]>("readonly",store=>store.index("reportId").getAll(reportId)).catch(()=>[]);
  const linked = link.meterId || link.keyId || link.alarmId;
  return entries
    .filter((e) => e.reportId === reportId)
    .filter((e) =>
      linked
        ? (link.meterId ? e.meterId === link.meterId : true) &&
          (link.keyId ? e.keyId === link.keyId : true) &&
          (link.alarmId ? e.alarmId === link.alarmId : true)
        : !e.meterId&&!e.keyId&&!e.alarmId,
    )
    .filter((e) => (linked || roomId === undefined ? true : e.roomId === roomId))
    .filter((e) => (linked || itemId === undefined ? true : e.itemId === itemId))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export type EnqueueTarget = {
  reportId: string;
  roomId?: string | null;
  itemId?: string | null;
  meterId?: string | null;
  keyId?: string | null;
  alarmId?: string | null;
  caption?: string | null;
};

/** Compresses and stores one captured file. Resolves once it is safely on disk. */
export async function enqueuePhoto(file: Blob, target: EnqueueTarget) {
  return enqueuePreparedPhoto(await prepareReportImage(file),target);
}

/** Reuse a reviewed image without decoding or lowering evidence quality again. */
export async function enqueuePreparedPhoto(prepared:PreparedImage & {captureTime?:string|null;sourceHash?:string|null},target:EnqueueTarget) {
  const entry: QueuedPhoto = {
    id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`,
    reportId: target.reportId,
    roomId: target.roomId ?? null,
    itemId: target.itemId ?? null,
    meterId: target.meterId ?? null,
    keyId: target.keyId ?? null,
    alarmId: target.alarmId ?? null,
    caption: target.caption ?? null,
    full: prepared.full,
    thumb: prepared.thumb,
    width: prepared.width,
    height: prepared.height,
    size: prepared.full.size,
    createdAt: Date.now(),
    captureTime: prepared.captureTime ?? null,
    sourceHash: target.itemId ? prepared.sourceHash ?? null : null,
    contentHash: target.itemId ? await blobHash(prepared.full) : null,
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
  };
  // Read and write in the same IndexedDB transaction to handle parallel bulk selection or tabs.
  if(entry.itemId){const db=await openDb();await new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction(STORE,"readwrite"),store=transaction.objectStore(STORE);let duplicate=false;
    const read=store.index("reportId").getAll(entry.reportId);
    read.onsuccess=()=>{duplicate=(read.result as QueuedPhoto[]).some(p=>p.itemId===entry.itemId&&exactPhotoMatch(p,entry));if(duplicate)transaction.abort();else store.put(entry);};
    transaction.oncomplete=()=>resolve();transaction.onabort=()=>reject(new Error(duplicate?DUPLICATE_PHOTO:"The photo could not be saved locally."));transaction.onerror=()=>reject(transaction.error??new Error("The photo store could not be written."));
  });}else await tx("readwrite", (store) => store.put(entry));
  await refreshCounts();
  void drain();
  return entry;
}

export async function removeQueued(id: string) {
  await tx("readwrite", (store) => store.delete(id));
  await refreshCounts();
}

export async function retryFailed(reportId?:string) {
  const entries = await allEntries();
  for (const entry of entries.filter((e) => (!reportId||e.reportId===reportId) && (e.attempts >= MAX_ATTEMPTS||e.lastError) && e.lastError!==DUPLICATE_PHOTO)) {
    await tx("readwrite", (store) => store.put({ ...entry, attempts: 0, nextAttemptAt: 0, lastError: null }));
  }
  await refreshCounts();
  void drain();
}

async function put(url: string, body: Blob, contentType: string) {
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),35000);
  let res:Response;try{res=await fetch(url,{method:"PUT",body,headers:{"Content-Type":contentType},signal:controller.signal});}finally{clearTimeout(timer);}
  if (!res.ok) throw new Error(`Upload rejected by storage (${res.status})`);
}

type DrainHook = (reportId: string) => void;
const uploadedHooks = new Set<DrainHook>();

/** Called after each successful upload so screens can refresh their photo lists. */
export function onPhotoUploaded(hook: DrainHook) {
  uploadedHooks.add(hook);
  return () => {
    uploadedHooks.delete(hook);
  };
}

let draining = false;
let drainRequested = false;

type UploadSlot = { storageKey: string; thumbKey: string; uploadUrl: string; thumbUploadUrl: string };
type Outcome = "uploaded" | "retry" | "offline";

/** Records a failed attempt with backoff, and drops photos the report will never accept. */
async function fail(entry: QueuedPhoto, error: unknown): Promise<Outcome> {
  const message = error instanceof Error ? error.message : "The photo could not be uploaded.";
  const duplicate=isDuplicatePhoto(error);
  const attempts = duplicate || /locked|not found|forbidden/i.test(message) ? MAX_ATTEMPTS : entry.attempts + 1;
  await tx("readwrite", (store) =>
    store.put({
      ...entry,
      attempts,
      nextAttemptAt: Date.now() + Math.min(60_000, 2 ** attempts * 1000),
      lastError: duplicate?DUPLICATE_PHOTO:message,
    }),
  );
  publish({ lastError: message });
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    publish({ online: false });
    return "offline";
  }
  // Never discard photographic evidence automatically, including on expired sessions or locked reports.
  return "retry";
}

async function upload(entry: QueuedPhoto, slot: UploadSlot): Promise<Outcome> {
  try {
    // The two objects are independent — send them together, not one after the other.
    let keys={storageKey:slot.storageKey,thumbKey:slot.thumbKey};
    try{await Promise.all([put(slot.uploadUrl,entry.full,"image/jpeg"),put(slot.thumbUploadUrl,entry.thumb,"image/jpeg")]);}
    catch(error){
      if(!navigator.onLine)throw error;
      // Authenticated, size-bounded fallback for browsers whose direct storage PUT is blocked.
      const base64=(blob:Blob)=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("Unable to read queued photo"));reader.readAsDataURL(blob);});
      if(entry.full.size+entry.thumb.size>2_500_000)throw new Error("Direct photo upload failed and the image is too large for the fallback. Retry on a stable connection.");
      keys=await client.photos.uploadFallback({reportId:entry.reportId,fullJpeg:await base64(entry.full),thumbJpeg:await base64(entry.thumb)});
    }
    await client.photos.register({
      reportId: entry.reportId,
      roomId: entry.roomId,
      itemId: entry.itemId,
      meterId: entry.meterId ?? null,
      keyId: entry.keyId ?? null,
      alarmId: entry.alarmId ?? null,
      storageKey: keys.storageKey,
      thumbKey: keys.thumbKey,
      contentType: "image/jpeg",
      width: entry.width,
      height: entry.height,
      size: entry.size,
      caption: entry.caption,
      captureTime: entry.captureTime ?? null,
      clientId: entry.id,
      sourceHash: entry.sourceHash ?? null,
    });
    await tx("readwrite", (store) => store.delete(entry.id));
    publish({ lastError: null });
    return "uploaded";
  } catch (error) {
    return fail(entry, error);
  }
}

/** How many photos travel to storage at once. Enough to saturate a mobile uplink. */
const UPLOAD_CONCURRENCY = 4;

export async function drain(): Promise<void> {
  // A photo queued mid-drain must not wait for the next sweep to be noticed.
  if (draining) {
    drainRequested = true;
    return;
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    publish({ online: false });
    return;
  }
  draining = true;
  publish({ online: true });
  try {
    for (;;) {
      const {data}=await supabase.auth.getSession();
      if(!data.session)break;
      const entries = await allEntries();
      const ready = entries
        .filter((e) => e.attempts < MAX_ATTEMPTS && e.nextAttemptAt <= Date.now())
        .sort((a, b) => a.createdAt - b.createdAt);
      if (!ready.length) break;

      // One presign round-trip covers the whole batch, so keep a batch to one report.
      const reportId = ready[0].reportId;
      const batch = ready.filter((e) => e.reportId === reportId).slice(0, UPLOAD_CONCURRENCY);

      publish({ uploading: batch[0].id });
      let outcomes: Outcome[] = [];
      try {
        const slots = await client.photos.presign({ reportId, count: batch.length, contentType: "image/jpeg" });
        // Keep registration ordered and avoid concurrent updates to the same report.
        for(let i=0;i<batch.length;i++)outcomes.push(await upload(batch[i],slots[i]));
        if (outcomes.includes("uploaded")) {
          for (const hook of uploadedHooks) hook(reportId);
        }
      } catch (error) {
        // Presigning failed, so it failed for every photo in the batch.
        for (const entry of batch) outcomes.push(await fail(entry, error));
      } finally {
        publish({ uploading: null });
        await refreshCounts();
      }

      if (outcomes.includes("offline")) break;
      // Nothing got through: back off rather than spinning on the same batch.
      if (!outcomes.includes("uploaded")) break;
    }
  } finally {
    draining = false;
    await refreshCounts();
  }
  if (drainRequested) {
    drainRequested = false;
    await drain();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    publish({ online: true });
    void drain();
  });
  window.addEventListener("offline", () => publish({ online: false }));
  supabase.auth.onAuthStateChange((_event,session)=>{if(session)setTimeout(()=>void drain(),0);});
  window.setInterval(() => void drain(), 15_000);
  void drain();
}
