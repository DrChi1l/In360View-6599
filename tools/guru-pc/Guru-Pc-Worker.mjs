import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
const home="https://www.in360view.co.uk";
const ollama="http://127.0.0.1:11434";
const model="guru-sort-v2:latest",chatModel="guru:latest";
const fixture="socket-01";
const stagedRooms=["General","Entrance / hallway","Living room","Kitchen","Bedroom","Bathroom","WC","Utility","Garden / exterior","Other"];
const labels=["Room overview","Walls","Ceiling","Flooring","Skirting","Door","Door frame","Door handle","Door lock","Door hinge","Window","Window sill","Window frame","Window handle","Curtains / blinds","Light fitting","Socket","Switch","Radiator","Worktop","Kitchen units","Cupboard handle","Drawer","Sink","Tap","Tiles / grout","Sealant","Oven","Hob","Extractor","Fridge","Freezer","Washing machine","Dishwasher","Microwave","Boiler","Bath","Shower","Shower screen","Toilet","Mirror","Towel rail","Basin","Bed","Mattress","Wardrobe","Sofa","Table","Chair","Smoke alarm","CO alarm","Meter","Keys","External area","Other / uncertain"];
const example="/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAFoAeADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6rooornNQooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKK4j7Tr/jXWLqx0K9bS9FtGMc1+gDNM4ORsII9B90j5Tkn5gtNK4m7Hb0Vyn/CofDX/P8Aat/39j/+Io/4VD4a/wCf7Vv+/sf/AMRV+zJ5jq6K5T/hUPhr/n+1b/v7H/8AEUf8Kh8Nf8/2rf8Af2P/AOIo9mHMdXRXKf8ACofDX/P9q3/f2P8A+Io/4VD4a/5/tW/7+x//ABFHsw5jq6K5T/hUPhr/AJ/tW/7+x/8AxFH/AAqHw1/z/at/39j/APiKPZhzHV0Vyn/CofDX/P8Aat/39j/+Io/4VD4a/wCf7Vv+/sf/AMRR7MOY6uiuU/4VD4a/5/tW/wC/sf8A8RR/wqHw1/z/AGrf9/Y//iKPZhzHV0Vyn/CofDX/AD/at/39j/8AiKP+FQ+Gv+f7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AMK06KLgZn/CO+H/APoBaZ/4CR/4Uf8ACO+H/wDoBaZ/4CR/4Vp0UXAzP+Ed8P8A/QC0z/wEj/wo/wCEd8P/APQC0z/wEj/wrToouBmf8I74f/6AWmf+Akf+FH/CO+H/APoBaZ/4CR/4Vp0UXAzP+Ed8P/8AQC0z/wABI/8ACj/hHfD/AP0AtM/8BI/8K06KLgNhjjhiSGGNY40UKiKMBQOAAOwp1FFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAf/9k=";
const uuid=/^[0-9a-f-]{36}$/i;
const secretFormat=/^[a-f0-9]{64}$/;
const payload={model,stream:false,think:false,options:{temperature:0,num_ctx:8192},format:{type:"object",additionalProperties:false,properties:{item:{type:"string",enum:labels}},required:["item"]},
 messages:[{role:"user",content:"The clerk chose the kitchen. Identify the main inventory item in the whole image. Return Other / uncertain if you cannot tell. Do not infer condition, function, or safety.",images:[example]}]};

function workerHttp(secret,transport){
 return async function post(route,body){
  const res=await transport(home+"/api/guru-pc/"+route,{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),
   headers:{"Authorization":"Bearer "+secret,"Content-Type":"application/json","X-In360View-Guru-Worker":"staged-v1","X-In360View-Guru-Chat":"text-v1"},body:JSON.stringify(body)});
  if(res.status===401||res.status===403||res.status===404)throw new Error("Pilot not enabled or worker access not accepted.");
  if(route==="complete"&&res.status===409)return null;
  if(!res.ok)throw new Error("In360View bridge returned HTTP "+res.status+".");
  return res.json();
 };
}

const guide=[
 "You are Guru, the In360View app help assistant for UK inventory clerks.",
 "Answer briefly using the facts below. If the facts are insufficient, say so and suggest using guided help. Never claim you accessed an account, report, camera, photo, document or calendar. Do not provide legal, safety, condition or liability assessments.",
 "Supported facts: Sign in while online before working offline. To start a new offline inspection, open New inspection, tap Offline at the top, and confirm. A property may first need to be prepared online. In a new offline draft, notes and photos stay on the phone until the clerk finishes locally and chooses Create online report & sync. Signing, PDFs and delivery need internet.",
 "For the app's room photo sorter, choose an editable report and room, then review and confirm the suggestions before uploading. The online Ask Guru test itself does not place images. Smart Fill builds text from clerk-verified ratings and observations, not from an automatic assessment. In report review, check missing evidence and incomplete assessments. No compliance certification is provided.",
].join(" ");
async function answerPcQuestion(secret,send,job,transport){
 if(typeof job.question!=="string"||!job.question.trim()||job.question.length>500)throw Error("Unexpected job; invalid chat question.");
 let result={mode:"chat",id:job.id,lease:job.lease,ok:false};
 try{
  const res=await transport(ollama+"/api/chat",{method:"POST",redirect:"error",signal:AbortSignal.timeout(120000),
   headers:{"Content-Type":"application/json"},body:JSON.stringify({
    model:chatModel,stream:false,think:false,options:{temperature:0.2,num_predict:400,num_ctx:4096},
    messages:[{role:"system",content:guide},{role:"user",content:job.question}],
   })});
  if(res.ok){
   const data=await res.json(),content=data?.message?.content;
   if(typeof content==="string"){
    const answer=content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim().slice(0,1200);
    if(answer)result={...result,ok:true,answer};
   }
  }
 }catch{}
 const done=await send("complete",result);
 return done===null?"cancelled":result.ok?"complete":"failed";
}

export async function runGuruPcOnce(secret,transport=fetch){
 if(!secretFormat.test(secret))throw Error("A 64-character setup key is required.");
 const send=workerHttp(secret,transport);
 const {job}=await send("claim",{});
 if(!job)return "idle";
 if(job.fixture==="chat-01"){
  if(!uuid.test(job.id)||!uuid.test(job.lease))throw Error("Unexpected job; invalid chat request.");
  return answerPcQuestion(secret,send,job,transport);
 }
 const staged=job.fixture==="staged-01";
 if((job.fixture!==fixture&&!staged)||!uuid.test(job.id)||!uuid.test(job.lease))throw Error("Unexpected job; stopped without sending an image.");
 if(staged&&(!stagedRooms.includes(job.room)||typeof job.image!=="string"||job.image.length>500_000||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(job.image)))throw Error("Unexpected job; invalid staged photo.");
 const request=staged?{...payload,messages:[{role:"user",content:"The clerk chose "+job.room+". Read the whole photo and identify the main inventory item, not an incidental background object. If you cannot tell, return Other / uncertain. Do not infer condition, function, or safety.",images:[job.image]}]}:payload;
 let result={id:job.id,lease:job.lease,ok:false};
 try {
  const r=await transport(ollama+"/api/chat",{method:"POST",redirect:"error",signal:AbortSignal.timeout(180000),
   headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
  if(r.ok){
   const x=JSON.parse((await r.json()).message.content);
   if(labels.includes(x.item))result={...result,ok:true,suggestion:x.item};
  }
 }catch{}
 const received=await send("complete",result);
 return received===null?"cancelled":result.ok?"complete":"failed";
}

async function main(){
 const secret=(process.env.IN360VIEW_GURU_PC_SECRET??"").trim();
 delete process.env.IN360VIEW_GURU_PC_SECRET;
 if(!secretFormat.test(secret))throw Error("In360View worker key is not set.");
 const tags=await fetch(ollama+"/api/tags",{signal:AbortSignal.timeout(8000),redirect:"error"}).then(r=>r.json()).catch(()=>null);
 if(!tags?.models?.some(m=>([model,chatModel].includes(m.model)||[model,chatModel].includes(m.name))&&!m.remote_host&&m.size>1_000_000_000))
  throw Error("Start Ollama and check that local Guru or Guru Sort is installed. Nothing was sent.");
 const deadline=Date.now()+60*60*1000;
 console.log("Guru PC worker waiting for the built-in test. Ctrl+C stops it. It closes after an hour.");
 while(Date.now()<deadline){
  try{
   const outcome=await runGuruPcOnce(secret);
   if(outcome!=="idle")console.log("Guru test: "+outcome+".");
  }catch(e){
   if(/access not accepted|Unexpected job/.test(e?.message??""))throw e;
   console.log("Temporary bridge connection issue. Retrying in 30 seconds.");
   await delay(30000);continue;
  }
  await delay(10000);
 }
 console.log("The private test session ended.");
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 main().catch(e=>{console.error(e?.message??"Worker stopped.");process.exitCode=1;});
