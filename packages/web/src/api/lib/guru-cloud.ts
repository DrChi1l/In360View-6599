import {GURU_LABELS} from "./guru-training";
import {INVENTORY_VISION_GUIDANCE} from "./guru-inventory-knowledge";
export const GURU_CLOUD_MODEL="alibaba/qwen3.7-flash";
export const GURU_CLOUD_MONTHLY_LIMIT=20;
export const guruCloudConfigured=()=>!!(process.env.VERCEL_OIDC_TOKEN||process.env.AI_GATEWAY_API_KEY);
export function parseGuruLabel(text:string):typeof GURU_LABELS[number]{
 const value=text.trim();
 return GURU_LABELS.find(x=>x.toLowerCase()===value.toLowerCase())??"Other / uncertain";
}
type Reference={image:string;label:string};
export async function suggestCloudLabel(image:string,room:string,framing:string,refs:Reference[]){
 const key=process.env.VERCEL_OIDC_TOKEN||process.env.AI_GATEWAY_API_KEY;
 if(!key)throw Error("Cloud credentials are not configured.");
 // Send no addresses, notes, report identifiers, property group codes or personal details.
 const parts:({type:"text";text:string}|{type:"image_url";image_url:{url:string}})[]=[{type:"text",text:"Classify the intended central subject of a property inventory photo. Ignore incidental objects. "+INVENTORY_VISION_GUIDANCE+"\nChoose exactly one of: "+GURU_LABELS.join("; ")+". Return only that label. If ambiguous, return Other / uncertain."}];
 for(const r of refs){parts.push({type:"text",text:"Approved example of "+r.label+"."},{type:"image_url",image_url:{url:"data:image/jpeg;base64,"+r.image}});}
 parts.push({type:"text",text:"Classify the following photo. Room: "+room+"; framing: "+framing+"."},{type:"image_url",image_url:{url:"data:image/jpeg;base64,"+image}});
 const response=await fetch("https://ai-gateway.vercel.sh/v1/chat/completions",{method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({model:GURU_CLOUD_MODEL,messages:[{role:"user",content:parts}],max_tokens:60,temperature:0,providerOptions:{gateway:{only:["alibaba"],zeroDataRetention:true,disallowPromptTraining:true}}}),signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error("Cloud model unavailable (HTTP "+response.status+"). No alternative provider was used.");
 const result=await response.json() as {choices?:{message?:{content?:string}}[]};
 const answer=result.choices?.[0]?.message?.content;
 if(typeof answer!=="string"||!answer.trim())throw Error("The model did not return a label.");
 return parseGuruLabel(answer);
}
