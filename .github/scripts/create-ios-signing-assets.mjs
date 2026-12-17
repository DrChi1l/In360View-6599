import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createPrivateKey,sign,X509Certificate,createHash} from "node:crypto";
import {execFileSync} from "node:child_process";

const [csrFile,transportCert,outDir]=process.argv.slice(2);
const {ASC_KEY_ID,ASC_ISSUER_ID,ASC_PRIVATE_KEY}=process.env;
const bundleIdentifier="uk.co.in360view.app";
const profileName="In360View AppStore CI 2026-12-17";
if(!csrFile||!transportCert||!outDir||!ASC_KEY_ID||!ASC_ISSUER_ID||!ASC_PRIVATE_KEY)throw Error("Missing signing setup input.");
const csr=readFileSync(csrFile,"utf8");
if(!csr.startsWith("-----BEGIN CERTIFICATE REQUEST-----"))throw Error("Invalid CSR.");
execFileSync("openssl",["req","-in",csrFile,"-verify","-noout"],{stdio:"ignore"});
const csrPub=execFileSync("openssl",["req","-in",csrFile,"-pubkey","-noout"]);
const fp=b=>createHash("sha256").update(b).digest("hex");
const pubHash=fp(execFileSync("openssl",["pkey","-pubin","-outform","DER"],{input:csrPub}));
const key=createPrivateKey(ASC_PRIVATE_KEY);
const enc=obj=>Buffer.from(JSON.stringify(obj)).toString("base64url");
const token=()=>{
 const now=Math.floor(Date.now()/1000);
 const unsigned=enc({alg:"ES256",kid:ASC_KEY_ID,typ:"JWT"})+"."+enc({iss:ASC_ISSUER_ID,iat:now,exp:now+300,aud:"appstoreconnect-v1"});
 return unsigned+"."+sign("sha256",Buffer.from(unsigned),{key,dsaEncoding:"ieee-p1363"}).toString("base64url");
};
const base="https://api.appstoreconnect.apple.com";
async function api(path,body){
 const u=new URL(path,base);
 if(u.origin!==base)throw Error("Unexpected Apple API origin");
 const response=await fetch(u,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token(),Accept:"application/json","Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 const json=await response.json().catch(()=>null);
 if(!response.ok||!json){
  const codes=Array.isArray(json?.errors)?json.errors.map(e=>String(e.code??"ERROR").replace(/[^A-Z0-9_.-]/gi,"").slice(0,70)).join(","):"";
  throw Error("Apple signing API "+response.status+(codes?" ("+codes+")":"")+". No certificates were revoked.");
 }
 return json;
}
async function list(path){
 const all=[];
 for(let n=0;path&&n<20;n++){
  const data=await api(path);
  all.push(...data.data);
  path=data.links?.next??null;
 }
 if(path)throw Error("Apple list exceeded safety limit.");
 return all;
}
const bundles=await list("/v1/bundleIds?filter%5Bidentifier%5D="+encodeURIComponent(bundleIdentifier));
if(bundles.length!==1)throw Error("Expected exactly one existing In360View bundle ID.");
const bundle=bundles[0];
const certificates=await list("/v1/certificates?filter%5BcertificateType%5D=DISTRIBUTION,IOS_DISTRIBUTION&limit=200");
function matching(c){try{return fp(new X509Certificate(Buffer.from(c.attributes.certificateContent,"base64")).publicKey.export({type:"spki",format:"der"}))===pubHash;}catch{return false;}}
let cert=certificates.find(matching);
if(!cert){
 const created=await api("/v1/certificates",{data:{type:"certificates",attributes:{certificateType:"DISTRIBUTION",csrContent:csr}}});
 cert=created.data;
}
if(!matching(cert))throw Error("Apple certificate does not match the prepared CSR.");
console.log("Matching Apple distribution certificate is available.");
let profile;
const profiles=await list("/v1/profiles?filter%5Bname%5D="+encodeURIComponent(profileName)+"&limit=200");
if(profiles.length>1)throw Error("Multiple profiles with expected name; refusing to guess.");
if(profiles.length===1){
 const p=profiles[0];
 const related=await list("/v1/profiles/"+p.id+"/certificates");
 if(!related.some(x=>x.id===cert.id)||p.attributes.profileState!=="ACTIVE")throw Error("Existing profile does not match prepared certificate. Do not revoke it automatically.");
 profile=(await api("/v1/profiles/"+p.id)).data;
}else{
 profile=(await api("/v1/profiles",{data:{type:"profiles",attributes:{name:profileName,profileType:"IOS_APP_STORE"},relationships:{bundleId:{data:{type:"bundleIds",id:bundle.id}},certificates:{data:[{type:"certificates",id:cert.id}]}}}})).data;
}
if(profile.attributes.profileType!=="IOS_APP_STORE"||!profile.attributes.profileContent)throw Error("Unexpected profile response.");
mkdirSync(outDir,{recursive:true,mode:0o700});
writeFileSync(outDir+"/distribution.cer",Buffer.from(cert.attributes.certificateContent,"base64"),{mode:0o600});
writeFileSync(outDir+"/In360View.mobileprovision",Buffer.from(profile.attributes.profileContent,"base64"),{mode:0o600});
execFileSync("tar",["-czf",outDir+"/assets.tar.gz","-C",outDir,"distribution.cer","In360View.mobileprovision"],{stdio:"ignore"});
execFileSync("openssl",["cms","-encrypt","-binary","-aes256","-in",outDir+"/assets.tar.gz","-outform","DER","-out",outDir+"/signing-assets.enc",transportCert],{stdio:"ignore"});
console.log("Encrypted signing asset package prepared. No private key was sent to Apple or recorded in an artifact.");
