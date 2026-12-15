import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Context } from "hono";
import { z } from "zod";
import { emailShell, escapeHtml, sendEmail } from "../lib/email";

const site="https://www.in360view.co.uk";
const verifyUrl="https://gnlfrpxzggvxwlycjigh.supabase.co/auth/v1/verify";
const action=z.enum(["signup","invite","magiclink","recovery","email_change","email","reauthentication"]);
const payload=z.object({
  user:z.object({email:z.string().email().max(254),new_email:z.string().max(254).optional()}),
  email_data:z.object({email_action_type:action,redirect_to:z.string().max(2048).optional(),
    token_hash:z.string().max(256).optional(),token_hash_new:z.string().max(256).optional(),token:z.string().max(30).optional()}),
});

export function validAuthEmailSignature(headers:Headers, body:string, secret:string, now=Math.floor(Date.now()/1000)){
  const id=headers.get("webhook-id")??"";
  const t=headers.get("webhook-timestamp")??"";
  const signature=headers.get("webhook-signature")??"";
  if(!/^[a-zA-Z0-9_-]{1,140}$/.test(id)||!/^\d{1,12}$/.test(t)||Math.abs(now-Number(t))>300||!signature||signature.length>2048)return false;
  const encoded=secret.replace(/^v1,whsec_/,"").replace(/^whsec_/,"");
  if(!/^[A-Za-z0-9+/]+=*$/.test(encoded))return false;
  const key=Buffer.from(encoded,"base64");
  if(key.length<32)return false;
  const expected=createHmac("sha256",key).update(id+"."+t+"."+body).digest();
  return signature.split(/\s+/).some(item=>{
    const [version,signed]=item.split(",");
    if(version!=="v1"||!signed||!/^[A-Za-z0-9+/]{43}=$/.test(signed))return false;
    const received=Buffer.from(signed,"base64");
    return received.length===expected.length&&timingSafeEqual(received,expected);
  });
}

const wording:Record<z.infer<typeof action>,readonly [string,string]> = {
  signup:["Confirm your In360View email","Confirm email"],
  invite:["You’re invited to In360View","Accept invitation"],
  magiclink:["Your In360View sign-in link","Sign in to In360View"],
  recovery:["Reset your In360View password","Reset password"],
  email_change:["Confirm your In360View email change","Confirm email change"],
  email:["Confirm your In360View email","Confirm email"],
  reauthentication:["Your In360View security code","Security code"],
};
function verificationLink(type:z.infer<typeof action>,hash:string,rawRedirect?:string){
  if(!/^[A-Za-z0-9_-]{16,256}$/.test(hash))throw new Error("Missing or invalid auth hash");
  const link=new URL(verifyUrl);
  const root=type==="recovery"?site+"/reset-password":site;
  let redirect=root;
  if(rawRedirect){
    const suggested=new URL(rawRedirect);
    const allowedPath=type==="recovery"?"/reset-password":"/";
    if(suggested.origin===site&&!suggested.username&&!suggested.password&&suggested.pathname===allowedPath&&!suggested.search&&!suggested.hash)redirect=suggested.href;
  }
  const verifyType=type==="email"?"signup":type;
  link.search=new URLSearchParams({token:hash,type:verifyType,redirect_to:redirect}).toString();
  return link.href;
}

export function authEmailMessages(input:unknown){
  const {user,email_data:meta}=payload.parse(input);
  const type=meta.email_action_type;
  const [subject,label]=wording[type];
  if(type==="reauthentication"){
    if(!meta.token||!/^\d{6,10}$/.test(meta.token))throw new Error("Invalid auth code");
    return [{to:user.email,subject,html:emailShell(subject,"<p>Your verification code is <strong>"+meta.token+"</strong>.</p><p>If you didn’t request it, ignore this email.</p>"),text:"Your In360View verification code is "+meta.token+". If you didn’t request it, ignore this email."}];
  }
  const messages:Array<{to:string;hash:string}>=[];
  if(type==="email_change"){
    const to=z.string().email().max(254).parse(user.new_email);
    if(meta.token_hash_new)messages.push({to:user.email,hash:meta.token_hash_new});
    messages.push({to,hash:meta.token_hash??""});
  }else messages.push({to:user.email,hash:meta.token_hash??""});
  const note=type==="recovery"?"Open the link in the same browser you used to request it.":"";
  return messages.map(({to,hash})=>{
    const link=verificationLink(type,hash,meta.redirect_to);
    const content="<p>"+escapeHtml(label)+" to continue.</p><p><a href=\""+escapeHtml(link)+"\">"+escapeHtml(label)+"</a></p>"+(note?"<p>"+note+"</p>":"")+"<p>If you didn’t request this, ignore this email.</p>";
    return {to,subject,html:emailShell(subject,content),text:[subject,link,note,"If you didn’t request this, ignore this email."].filter(Boolean).join("\n\n")};
  });
}

export async function authEmailHook(c:Context){
  const secret=process.env.IN360VIEW_AUTH_EMAIL_HOOK_SECRET?.trim();
  if(!secret)return c.json({error:{http_code:503,message:"Authentication email is not configured."}},503);
  const body=await c.req.text();
  if(!validAuthEmailSignature(c.req.raw.headers,body,secret))return c.json({error:{http_code:401,message:"Invalid webhook signature."}},401);
  const id=c.req.header("webhook-id")!;
  let messages:ReturnType<typeof authEmailMessages>;
  try{messages=authEmailMessages(JSON.parse(body));}catch{return c.json({error:{http_code:400,message:"Invalid auth email payload."}},400);}
  try{
    await Promise.all(messages.map((m,i)=>sendEmail({...m,idempotencyKey:"supabase-auth-"+createHash("sha256").update(id+"-"+i).digest("hex"),signal:AbortSignal.timeout(4000)})));
    return c.json({});
  }catch{
    console.warn("AUTH_EMAIL_DELIVERY_FAILED");
    return c.json({error:{http_code:502,message:"Authentication email delivery failed."}},502);
  }
}
