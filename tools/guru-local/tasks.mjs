// Mode-specific instructions; item labels are context, never evidence.
export const tasks = {
 rewrite: {label:"Smart Polish",images:0,instruction:"Rewrite clerk notes without adding, removing or changing findings, uncertainty, negation, counts, measurements, identifiers or test status. Return only polished observations; flag ambiguities separately."},
 description: {label:"Smart Description",images:1,instruction:"Focus only on the named item. Describe clearly visible appearance, finish, colour and fittings. Do not assign exact material, model, dimensions or condition rating. Say when the item or detail is not visible. Do not assess other items."},
 comments: {label:"Smart Comments",images:1,instruction:"Focus on the named item and its visible surface marks or imperfections. Distinguish marks from confirmed damage. Do not call an ambiguous mark a scratch, chip, stain, corrosion or mould. Describe location only when clear. If no clear defect can be established, say that no specific defect can be confirmed from this image; never certify absence. List uncertainties separately."},
 compare: {label:"Smart Compare",images:2,instruction:"Compare only the same named item in image 1 (check-in) and image 2 (check-out). Keep dates and evidence separate. Describe visible differences only if viewpoints and lighting permit comparison. If a difference may reflect perspective, lighting, obstruction or poor image quality, flag it as uncertain. Do not assign liability, deposit deductions, cause, age or new damage. Never certify that nothing changed."},
 review: {label:"Smart Review",images:0,instruction:"Review supplied inspection entries for missing observations, inconsistent ratings/comments, omitted test status and unclear wording. Return a short checklist of specific issues, not replacement observations. Do not infer missing facts, diagnose hazards or decide compliance. If there are no obvious inconsistencies in supplied text, say that only."},
};
export const aliases={vision:"comments",polish:"rewrite"};
export function taskFor(mode){return tasks[aliases[mode]??mode];}
export const MODEL = process.env.GURU_MODEL || "qwen3-vl:8b";
if(!["qwen3-vl:4b","qwen3-vl:8b"].includes(MODEL))throw new Error("GURU_MODEL must be qwen3-vl:4b or qwen3-vl:8b.");
export const CONTEXT = Number(process.env.GURU_CONTEXT || 16384);
if(![8192,16384,32768].includes(CONTEXT))throw new Error("GURU_CONTEXT must be 8192, 16384 or 32768.");
// Conservative warning heuristics. Not an accuracy or evidence verifier.
export function draftWarnings(mode,draft,input){
 const warnings=[];
 if(taskFor(mode).images){
   if(/\b(structurally sound|fully functional|in working order|no further inspection required|no urgent remediation|safe to use|compliant|tenant caused|landlord responsible|no leaks?|no water leakage)\b/i.test(draft))warnings.push("Unsupported safety, functionality, liability or completeness claim. Correct before use.");
   if(/\b(\d+(?:\.\d+)?\s*(?:mm|cm|metres?|meters?)\b|granite|solid oak|oak veneer|double.glazed|13a|filter|corrosion|mould|water damage)\b/i.test(draft))warnings.push("Verify any specific measurement, material, component identity or diagnosis against independent evidence.");
 }
 if(mode==="rewrite"||mode==="polish"){
   const tokens=input.match(/\b\d+(?:[.,]\d+)*\b/g)??[];
   if(tokens.some(n=>!draft.includes(n)))warnings.push("Check original numeric values, identifiers and counts; a number may have changed or been omitted.");
   if(/\b(not tested|untested|not inspected|unconfirmed|not verified|unknown|possible|appears|not confirmed)\b/i.test(input)&&!/\b(not|untested|unconfirmed|unknown|possible|appears|uncertain|unverified|requires verification)\b/i.test(draft))warnings.push("An original uncertainty or inspection limitation may have been removed.");
 }
 return warnings;
}
