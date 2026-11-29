const $ = id => document.getElementById(id);
let output = null;
const mode = $("mode"), form = $("form"), photo = $("photo"), evidence = $("evidence");
function updateMode() {
  const vision = mode.value === "vision";
  $("photo-field").hidden = !vision;
  photo.required = vision;
  $("input-label").textContent = vision ? "Item label / test context" : "Clerk notes";
  if (!vision) photo.value = "";
}
function clearResult() {
  output = null;
  $("draft").textContent = "";
  $("checks").replaceChildren();
  $("result").hidden = true;
  $("copied").textContent = "";
}
mode.addEventListener("change", () => { updateMode(); clearResult(); });
form.addEventListener("submit", async event => {
  event.preventDefault();
  clearResult();
  $("run").disabled = true;
  mode.disabled = true;
  evidence.disabled = true;
  photo.disabled = true;
  $("status").textContent = "Running the local model…";
  try {
    const body = { mode: mode.value, input: evidence.value.trim() };
    if (mode.value === "vision") {
      const file = photo.files[0];
      if (!file || file.size > 8 * 1024 * 1024) throw Error("Select a JPEG or PNG up to 8 MB.");
      body.image = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }
    const response = await fetch("/analyse", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Local inference failed.");
    output = data;
    $("draft").textContent = data.draft;
    const checks = data.verification.length ? data.verification : ["No specific checks returned. Verify the entire draft yourself."];
    for (const check of checks) { const li = document.createElement("li"); li.textContent = check; $("checks").append(li); }
    $("result").hidden = false;
    $("status").textContent = "Draft ready for review.";
  } catch(error) { $("status").textContent = error.message || "Unable to analyse."; }
  finally { $("run").disabled = false; mode.disabled = false; evidence.disabled = false; photo.disabled = false; }
});
$("copy").addEventListener("click", async () => {
  if (!output) return;
  try { await navigator.clipboard.writeText(JSON.stringify(output)); $("copied").textContent = "Draft package copied."; }
  catch { $("copied").textContent = "Clipboard unavailable. Select and copy the draft text manually."; }
});
$("clear").addEventListener("click", () => { form.reset(); clearResult(); updateMode(); $("status").textContent = ""; });
updateMode();
