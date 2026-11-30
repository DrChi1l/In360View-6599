const $ = id => document.getElementById(id);
let output = null;
let source = null;
const photoSize=$("photo-size");
const toBase64=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
async function preparePhoto(file,limit){
 if(!file||file.size>8*1024*1024||!["image/jpeg","image/png"].includes(file.type))throw Error("Select JPEG or PNG photos up to 8 MB each.");
 const bitmap=await createImageBitmap(file);
 try{
 const original={width:bitmap.width,height:bitmap.height,bytes:file.size};
 const scale=limit==="original"?1:Math.min(1,Number(limit)/Math.max(bitmap.width,bitmap.height));
 if(scale===1)return {base64:await toBase64(file),original,sent:original};
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Cannot prepare photo.");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Cannot resize photo.")),"image/jpeg",0.9));
 return {base64:await toBase64(blob),original,sent:{width:canvas.width,height:canvas.height,bytes:blob.size}};
 }finally{bitmap.close();}
}
const mode = $("mode"), form = $("form"), photo = $("photo"), after=$("after"), evidence = $("evidence");
function updateMode(){
 const compare=mode.value==="compare";
 const vision=["description","comments","compare"].includes(mode.value);
 $("photo-field").hidden=!vision;photo.required=vision;$("optimise-field").hidden=!vision;
 $("after-field").hidden=!compare;after.required=compare;
 $("input-label").textContent=vision?"Room / item label and relevant clerk context":mode.value==="review"?"Report entries to check":"Clerk notes";
 $("task-hint").textContent=compare?"Choose the check-in photo first and check-out photo second. Same item only.":vision?"Use one clearly framed item, not an entire room.":"Use synthetic text only.";
 if(!vision)photo.value="";if(!compare)after.value="";
}
function clearResult() {
  output = null;
  source = null;
  $("correction").value = "";
  $("review-outcome").value="";$("metrics").textContent="";$("image-metrics").textContent="";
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
  photo.disabled = true;after.disabled=true;photoSize.disabled=true;
  const started=performance.now();
  const timer=setInterval(()=>{$("status").textContent="Running locally… "+Math.floor((performance.now()-started)/1000)+"s";},1000);
  $("status").textContent = "Preparing local request…";
  try {
    const body = { mode: mode.value, input: evidence.value.trim() };
    let imageInfo=[];
    if(["description","comments","compare"].includes(mode.value)){
      const selected=mode.value==="compare"?[photo.files[0],after.files[0]]:[photo.files[0]];
      const prepared=await Promise.all(selected.map(file=>preparePhoto(file,photoSize.value)));
      body.images=prepared.map(p=>p.base64);
      imageInfo=prepared.map(({original,sent})=>({original,sent}));
    }
    const response = await fetch("/analyse", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Local inference failed.");
    output = data;
    source = { mode: body.mode, input: body.input, imageInfo, photoSize:body.images?photoSize.value:null };
    $("copy").disabled=["compare","review"].includes(body.mode);
    $("correction").value = data.draft;
    $("draft").textContent = data.draft;
    const checks = data.verification.length ? data.verification : ["No specific checks returned. Verify the entire draft yourself."];
    for (const check of checks) { const li = document.createElement("li"); li.textContent = check; $("checks").append(li); }
    const m=data.performance;
    $("metrics").textContent=m?["Total "+((performance.now()-started)/1000).toFixed(1)+" s",m.model,m.promptTokens===null?null:m.promptTokens+" input tokens",m.generatedTokens===null?null:m.generatedTokens+" output tokens",m.tokensPerSecond===null?null:m.tokensPerSecond+" tokens/s",m.loadMs===null?null:"Model load "+(m.loadMs/1000).toFixed(1)+" s"].filter(Boolean).join(" · "):"";
    $("image-metrics").textContent=imageInfo.map((p,i)=>"Photo "+(i+1)+": "+p.original.width+" × "+p.original.height+" → "+p.sent.width+" × "+p.sent.height).join(" · ");
    $("result").hidden = false;
    $("status").textContent = "Draft ready for review.";
  } catch(error) { $("status").textContent = error.message || "Unable to analyse."; }
  finally { clearInterval(timer); $("run").disabled = false; mode.disabled = false; evidence.disabled = false; photo.disabled = false; after.disabled=false;photoSize.disabled=false; }
});
$("copy").addEventListener("click", async () => {
  if (!output||$("copy").disabled) return;
  try { await navigator.clipboard.writeText(JSON.stringify({draft:output.draft,verification:output.verification,requiresClerkApproval:true})); $("copied").textContent = "Draft package copied."; }
  catch { $("copied").textContent = "Clipboard unavailable. Select and copy the draft text manually."; }
});
$("clear").addEventListener("click", () => { form.reset(); clearResult(); updateMode(); $("status").textContent = ""; });
updateMode();

function updateExport() {
 $("export").disabled = !output || !source || !$("synthetic").checked || !$("correction").value.trim() || !$("review-outcome").value;
}
$("correction").addEventListener("input", () => { $("synthetic").checked=false; updateExport(); });
$("synthetic").addEventListener("change", updateExport);
$("review-outcome").addEventListener("change",()=>{$("synthetic").checked=false;updateExport();});
$("export").addEventListener("click", async () => {
 if ($("export").disabled || !source || !output) return;
 const example = { schemaVersion:2, syntheticOnly:true, reviewed:true, mode:source.mode, input:source.input,
  originalDraft:output.draft, correctedDraft:$("correction").value.trim(), createdAt:new Date().toISOString(),
  imageIncluded:false, reviewOutcome:$("review-outcome").value, performance:output.performance??null, photoSize:source.photoSize, imageInfo:source.imageInfo };
 try { await navigator.clipboard.writeText(JSON.stringify(example)); $("feedback-status").textContent="Reviewed example copied. Keep it in your private synthetic dataset."; }
 catch { $("feedback-status").textContent="Clipboard unavailable; no example exported."; }
});
