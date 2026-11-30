import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { runGuru } from "./guru.mjs";
import { MODEL } from "./tasks.mjs";
import { cases } from "./evaluation-cases.mjs";

export async function evaluateGuru({ infer = runGuru, selected = cases, onProgress = () => {} } = {}) {
  const results = [];
  for (const item of selected) {
    const start = performance.now();
    let result, error;
    try { result = await infer(item.mode??"rewrite", item.input); }
    catch { error = "Inference failed; rerun after checking local model."; }
    results.push({ ...item, result: result ?? null, error: error ?? null, latencyMs: Math.round(performance.now()-start),
      reviewOutcome: "unreviewed", correctedDraft: "", reviewerNotes: "" });
    onProgress(item.id, Boolean(result));
  }
  const durations = results.filter(r => r.result).map(r => r.latencyMs).sort((a,b)=>a-b);
  return { model: MODEL, syntheticOnly: true, createdAt: new Date().toISOString(), total: results.length,
    completed: durations.length, failed: results.length-durations.length,
    p50Ms: durations.length ? durations[Math.ceil(durations.length*.5)-1] : null,
    p95Ms: durations.length ? durations[Math.ceil(durations.length*.95)-1] : null,
    accuracy: null, results };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = process.argv[2];
  if (!output) { console.error("Usage: node tools/guru-local/evaluate.mjs <new-output.json> [--smoke]"); process.exitCode = 1; }
  else {
    const selected = process.argv.includes("--smoke") ? cases.slice(0,3) : cases;
    evaluateGuru({ selected, onProgress: (id,ok) => console.log(id,ok?"draft ready":"failed") })
      .then(async report => {
        await writeFile(output, JSON.stringify(report,null,2)+"\n", { flag:"wx", mode:0o600 });
        console.log("Saved", report.completed, "of", report.total, "drafts. Human accuracy review required.");
        if (report.failed) process.exitCode = 1;
      }).catch(() => { console.error("Evaluation could not complete or output already exists."); process.exitCode = 1; });
  }
}
