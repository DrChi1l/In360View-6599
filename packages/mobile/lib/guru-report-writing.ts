import {observationsForItem} from "../../web/src/web/lib/guru";

const conditionLabels = new Map([
  ["excellent","excellent"],["good","good"],["fair","fair"],["poor","poor"],["damaged","damaged"],
]);
const cleanlinessLabels = new Map([
  ["clean","clean"],["generally_clean","generally clean"],["fair","fair"],["poor","poor"],["very_poor","very poor"],
]);

export type GuruWritingFacts = {
  name:string;
  condition?:string|null;
  cleanliness?:string|null;
  confirmed?:readonly string[];
};

export function guruWritingOptions(name:string) {
  // A standalone tap title should offer the same specific evidence wording as basin fittings.
  return observationsForItem(/\btaps?\b/i.test(name)?"basin "+name:name);
}

/** Draft from explicit choices only. Never interpret photographs, faults, readings or liability. */
export function draftGuruObservation({name,condition,cleanliness,confirmed=[]}:GuruWritingFacts) {
  const grade=conditionLabels.get(condition??"");
  const clean=cleanlinessLabels.get(cleanliness??"");
  const allowed=new Set(guruWritingOptions(name));
  const details=[...new Set(confirmed)].filter(value=>allowed.has(value));
  const rating=grade&&clean
    ? "Condition: "+grade+". Cleanliness: "+clean+"."
    : grade?"Condition: "+grade+".":clean?"Cleanliness: "+clean+".":"";
  const detail=details.length?details.map((v,i)=>i?v.toLowerCase():v).join("; ")+".":"";
  return [rating,detail].filter(Boolean).join("\n");
}

/** Concise report sentences from the same confirmed facts; no image inference. */
export function draftGuruReportComment({name,condition,cleanliness,confirmed=[]}:GuruWritingFacts) {
  const grade=conditionLabels.get(condition??"");
  const clean=cleanlinessLabels.get(cleanliness??"");
  const allowed=new Set(guruWritingOptions(name));
  const details=[...new Set(confirmed)].filter(value=>allowed.has(value));
  const conditionSentence=grade==="damaged"?"Damage noted.":grade?`In ${grade} condition.`:"";
  const cleanSentence=clean==="clean"?"Clean on inspection.":clean==="generally clean"?"Generally clean on inspection.":clean?`Cleanliness rated ${clean}.`:"";
  return [conditionSentence,cleanSentence,...details.map(value=>value.replace(/[.!?]+$/,"")+".")].filter(Boolean).join(" ");
}

function comparable(text:string) {
  return text.trim().replace(/\s+/g," ").replace(/[.!?]$/,"").toLowerCase();
}

/** Keep the original byte-for-byte and skip generated lines already recorded. */
export function addGuruObservation(existing:string,suggestion:string) {
  const seen = new Set(existing.split(/\r?\n/).map(comparable).filter(Boolean));
  const parts=suggestion.split("\n").filter(line=>{
    const key=comparable(line);
    if(!key||seen.has(key))return false;
    seen.add(key);
    return true;
  });
  if(!parts.length)return existing;
  return existing+(existing.trim()&&!existing.endsWith("\n")?"\n":"")+parts.join("\n");
}

// Only expand explicit shorthand and format ordinary note fragments.
// Protect structured/literal lines (serials, paths, URLs, quotes, IDs, readings).
const literal = /https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|["“”„`<>\\]|(?:^|\b)(?:serial|model|ref|mpan|mprn|reading|meter)\s*(?:number|no\.?|id|#|:)|\b[A-Z]{2,}[-/]?\d+\b/i;
const noteStarts = /^(there|a|an|the|no|not|light|minor|small|large|slight|visible|some|both|one|two|three|\d+\s+(?:mm|cm|m|marks?|chips?|scratches?|scuffs?|holes?|cracks?)|marks?|scuffs?|scratches?|chips?|cracks?|stains?|dust|residue|grease|paint|door|window|tap|floor|sealant|wall|ceiling|handle|left|right|faint|faded|oven)\b/i;

const countableIssues = "marks|scuffs|scratches|chips|cracks|stains|holes|dents";
const countedIssue = "(?:two|three|four|five|six|seven|eight|nine|ten|[2-9]\\d*|1[0-9]+)\\s+(?:"+countableIssues+")\\b";
const singularIssue = "(?:a|one|1)\\s+(?:mark|scuff|scratch|chip|crack|stain|hole|dent)\\b";
const pluralAgreement = new RegExp("^there is(?= "+countedIssue+")","i");
const singularAgreement = new RegExp("^there are(?= "+singularIssue+")","i");

export function rewriteGuruObservation(note:string) {
  return note.split(/(\r\n|\n|\r)/).map(line=>{
    if(!line||line==="\n"||line==="\r"||line==="\r\n"||literal.test(line)||!noteStarts.test(line.trimStart())) return line;
    let text=line.trim()
      .replace(/(^|[ \t])w\/o(?=[ \t]|$)/gi,"$1without")
      .replace(/(^|[ \t])w\/(?=[ \t]|$)/gi,"$1with");
    text=text.replace(pluralAgreement,"There are").replace(singularAgreement,"There is");
    text=text.replace(/^[a-z]/,letter=>letter.toUpperCase());
    // Do not punctuate dimension/serial-only fragments or disturb existing punctuation.
    if (/[a-z0-9]$/i.test(text) && /[a-z]{3}/i.test(text)) text+=".";
    return text;
  }).join("");
}
