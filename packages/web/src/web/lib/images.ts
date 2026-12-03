/**
 * Client-side image preparation. Every inspection photo is downscaled and
 * re-encoded before it leaves the device: a full-size JPEG for the report and a
 * small square-ish thumbnail for the grids. An inspection can hold 700+ photos,
 * so the browser must never hold originals in memory longer than one file.
 *
 * Decoding a 12 MP JPEG and re-encoding it twice takes long enough to freeze
 * scrolling and button taps, so the work is handed to a small pool of workers
 * (see ./image-worker.ts) and several photos are compressed at once. Browsers
 * without OffscreenCanvas fall back to the original main-thread path.
 */

import type { PrepareRequest, PrepareResponse } from "./image-worker";
import {isHeifPhoto} from "./heif-format";

const FULL_MAX_EDGE = 1800;
const THUMB_MAX_EDGE = 420;
const FULL_QUALITY = 0.82;
const THUMB_QUALITY = 0.7;

export type PreparedImage = {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
};

function fit(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/* ---------------------------------------------------------------- main thread */

async function decode(file: Blob): Promise<{ source: ImageBitmap | HTMLImageElement; width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height };
    } catch {
      // Some camera formats can be decoded by an image element only.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("The image could not be read."));
      el.src = url;
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function render(
  source: CanvasImageSource,
  size: { width: number; height: number },
  quality: number,
): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle="#fff";ctx.fillRect(0,0,size.width,size.height);
  ctx.drawImage(source, 0, 0, size.width, size.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve({ canvas, blob }) : reject(new Error("The image could not be compressed."))),
      "image/jpeg",
      quality,
    );
  });
}

async function prepareOnMainThread(file: Blob, heif=false): Promise<PreparedImage> {
  let decoded:Awaited<ReturnType<typeof decode>>;
  try{decoded=await decode(file);}catch(error){
    if(!heif)throw error;
    if(file.size>30*1024*1024)throw new Error("Choose a HEIC or HEIF photograph smaller than 30 MB.");
    // Browser-native decoding first (Safari); otherwise load the pinned local decoder.
    // No network transfer of photographs, no third-party conversion service.
    try{
      const {heicTo}=await import("heic-to/csp");
      const jpeg=await heicTo({blob:file,type:"image/jpeg",quality:0.95});
      decoded=await decode(jpeg);
    }catch{throw new Error("This HEIC/HEIF photograph could not be converted. Try another original photo or export this file as JPEG.");}
  }
  const {source,width,height}=decoded;
  const fullSize = fit(width, height, FULL_MAX_EDGE);
  let full:Awaited<ReturnType<typeof render>>;
  try{full=await render(source,fullSize,FULL_QUALITY);}finally{if("close" in source&&typeof source.close==="function")source.close();}
  // The thumbnail is resampled from the downscaled canvas, not the original.
  const thumbSize = fit(fullSize.width, fullSize.height, THUMB_MAX_EDGE);
  const thumb = await render(full.canvas, thumbSize, THUMB_QUALITY);
  return { full: full.blob, thumb: thumb.blob, width: fullSize.width, height: fullSize.height };
}

/* -------------------------------------------------------------- worker pool */

type Job = {
  request: Omit<PrepareRequest, "id">;
  resolve: (value: PreparedImage) => void;
  reject: (error: Error) => void;
};

type Slot = { worker: Worker; job: (Job & { id: number }) | null; timer?: ReturnType<typeof setTimeout> };
function breakPool(error:Error){poolBroken=true;for(const slot of slots??[]){clearTimeout(slot.timer);slot.job?.reject(error);slot.job=null;slot.worker.terminate();}slots=null;for(const job of waiting.splice(0))job.reject(error);}


/** Compression runs in parallel with the network, so a couple of cores is plenty. */
function poolSize() {
  const cores = typeof navigator === "undefined" ? 0 : (navigator.hardwareConcurrency ?? 0);
  return Math.max(2, Math.min(4, cores ? cores - 1 : 2));
}

function workersSupported() {
  return (
    typeof Worker === "function" &&
    typeof OffscreenCanvas === "function" &&
    typeof createImageBitmap === "function" &&
    typeof OffscreenCanvas.prototype.convertToBlob === "function"
  );
}

let slots: Slot[] | null = null;
let poolBroken = false;
let nextJobId = 1;
const waiting: Job[] = [];

function settle(slot: Slot, response: PrepareResponse) {
  const job = slot.job;
  if(!job||job.id!==response.id)return;
  clearTimeout(slot.timer);
  slot.job = null;
  if (job.id === response.id) {
    if (response.ok) {
      job.resolve({ full: response.full, thumb: response.thumb, width: response.width, height: response.height });
    } else {
      job.reject(new Error(response.error));
    }
  }
  pump();
}

function spawn(): Slot {
  const worker = new Worker(new URL("./image-worker.ts", import.meta.url), { type: "module" });
  const slot: Slot = { worker, job: null };
  worker.onmessage = (event: MessageEvent<PrepareResponse>) => settle(slot, event.data);
  worker.onerror = () => breakPool(new Error("The image worker could not start."));
  worker.onmessageerror=()=>breakPool(new Error("The image worker could not return its result."));
  return slot;
}

function pump() {
  if (!slots || poolBroken) return;
  for (const slot of slots) {
    if (slot.job) continue;
    const job = waiting.shift();
    if (!job) return;
    const id = nextJobId++;
    slot.job = { ...job, id };
    slot.timer=setTimeout(()=>breakPool(new Error("Image processing timed out.")),45000);
    try{slot.worker.postMessage({...job.request,id} satisfies PrepareRequest);}catch{breakPool(new Error("Unable to send image to worker."));return;}
  }
}

function prepareInWorker(file: Blob): Promise<PreparedImage> {
  if(poolBroken)return Promise.reject(new Error("Image workers unavailable."));
  if (!slots) {slots=[];try{for(let i=0;i<poolSize();i++)slots.push(spawn());}catch(error){breakPool(new Error("Unable to start image workers."));throw error;}}
  return new Promise<PreparedImage>((resolve, reject) => {
    waiting.push({
      request: {
        file,
        fullMaxEdge: FULL_MAX_EDGE,
        thumbMaxEdge: THUMB_MAX_EDGE,
        fullQuality: FULL_QUALITY,
        thumbQuality: THUMB_QUALITY,
      },
      resolve,
      reject,
    });
    pump();
  });
}

/**
 * Compresses one captured file into a full-size JPEG and a thumbnail. Safe to
 * call for many files at once: the worker pool bounds how many decode at a time
 * so memory stays flat even on a 700-photo inspection.
 */
let mainTail:Promise<unknown>=Promise.resolve();
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const heif=await isHeifPhoto(file);
  // Serialize high-memory HEIF decoding; conventional photos retain the worker pool.
  if (!heif && !poolBroken && workersSupported()) {
    try {
      return await prepareInWorker(file);
    } catch {
      // Retry this file with the browser's image element and regular canvas.
    }
  }
  const next=mainTail.then(()=>prepareOnMainThread(file,heif));mainTail=next.catch(()=>{});return next;
}
