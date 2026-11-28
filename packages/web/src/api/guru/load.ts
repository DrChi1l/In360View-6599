/**
 * Loads the weights once per warm function instance: from GURU_MODEL_PATH (local development),
 * otherwise from the private storage bucket (key GURU_MODEL_KEY, default models/guru.bin), so a
 * retrained model is published by uploading one file, without redeploying.
 */
import { readFile } from "node:fs/promises";
import { getObjectBytes } from "../lib/s3";
import { GuruModel } from "./model";

let cached: Promise<GuruModel> | null = null;

export function loadGuru(): Promise<GuruModel> {
  cached ??= (async () => {
    const path = process.env.GURU_MODEL_PATH?.trim();
    const bytes = path
      ? new Uint8Array(await readFile(path))
      : await getObjectBytes(process.env.GURU_MODEL_KEY?.trim() || "models/guru.bin");
    if (!bytes) throw new Error("GURU model file not found");
    return new GuruModel(bytes);
  })().catch((e) => {
    cached = null; // try again on the next request
    throw e;
  });
  return cached;
}
