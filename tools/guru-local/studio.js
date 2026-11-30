const $ = id => document.getElementById(id);
let output = null;
let source = null;
const mode = $("mode"), form = $("form"), photo = $("photo"), after=$("after"), evidence = $("evidence");
function updateMode(){
 const compare=mode.value==="compare";
 const vision=["description","comments","compare"].includes(mode.value);
 $("photo-field").hidden=!vision;photo.required=vision;
 $("after-field").hidden=!compare;after.required=compare;
 $("input-label").textContent=vision?"Room / item label and relevant clerk context":mode.value==="review"?"Report entries to check":"Clerk notes";
 $("task-hint").textContent=compare?"Choose the check-in photo first and check-out photo second. Same item only.":vision?"Use one clearly framed item, not an entire room.":"Use synthetic text only.";
 if(!vision)photo.value="";if(!compare)after.value="";
}
function clearResult() {
  output = null;
  source = null;
  $("correction").value = "";
  $("synthetic").checked = false;
  $("export").disabled = true;
  $("feedback-status").textContent = "";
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
  photo.disabled = true;after.disabled=true;
  $("status").textContent = "Running the local model…";
  try {
    const body = { mode: mode.value, input: evidence.value.trim() };
    if(["description","comments","compare"].includes(mode.value)){
      const selected=mode.value==="compare"?[photo.files[0],after.files[0]]:[photo.files[0]];
      body.images=await Promise.all(selected.map(file=>{
        if(!file||file.size>8*1024*1024||!["image/jpeg","image/png"].includes(file.type))throw Error("Select JPEG or PNG photos up to 8 MB each.");
        return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});
      }));
    }
    const response = await fetch("/analyse", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Local inference failed.");
    output = data;
    source = { mode: body.mode, input: body.input };
    $("copy").disabled=["compare","review"].includes(body.mode);
    $("correction").value = data.draft;
    $("draft").textContent = data.draft;
    const checks = data.verification.length ? data.verification : ["No specific checks returned. Verify the entire draft yourself."];
    for (const check of checks) { const li = document.createElement("li"); li.textContent = check; $("checks").append(li); }
    $("result").hidden = false;
    $("status").textContent = "Draft ready for review.";
  } catch(error) { $("status").textContent = error.message || "Unable to analyse."; }
  finally { $("run").disabled = false; mode.disabled = false; evidence.disabled = false; photo.disabled = false; after.disabled=false; }
});
$("copy").addEventListener("click", async () => {
  if (!output||$("copy").disabled) return;
  try { await navigator.clipboard.writeText(JSON.stringify(output)); $("copied").textContent = "Draft package copied."; }
  catch { $("copied").textContent = "Clipboard unavailable. Select and copy the draft text manually."; }
});
$("clear").addEventListener("click", () => { form.reset(); clearResult(); updateMode(); $("status").textContent = ""; });
updateMode();

function updateExport() {
 $("export").disabled = !output || !source || !$("synthetic").checked || !$("correction").value.trim();
}
$("correction").addEventListener("input", () => { $("synthetic").checked=false; updateExport(); });
$("synthetic").addEventListener("change", updateExport);
$("export").addEventListener("click", async () => {
 if ($("export").disabled || !source || !output) return;
 const example = { schemaVersion:1, syntheticOnly:true, reviewed:true, mode:source.mode, input:source.input,
  originalDraft:output.draft, correctedDraft:$("correction").value.trim(), createdAt:new Date().toISOString(),
  imageIncluded:false };
 try { await navigator.clipboard.writeText(JSON.stringify(example)); $("feedback-status").textContent="Reviewed example copied. Keep it in your private synthetic dataset."; }
 catch { $("feedback-status").textContent="Clipboard unavailable; no example exported."; }
});
