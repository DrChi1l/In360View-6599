import Constants from "expo-constants";
import {Directory, File, Paths} from "expo-file-system";
import {createDownloadResumable} from "expo-file-system/legacy";
import {manipulateAsync, SaveFormat} from "expo-image-manipulator";
import {getNetworkStateAsync, NetworkStateType} from "expo-network";
import {sha256} from "@noble/hashes/sha2.js";
import {bytesToHex} from "@noble/hashes/utils.js";
import {guruCandidates, guruPhotoPrompt, parseGuruPhotoSuggestion, type GuruRoomItem} from "./guru-phone-routing";

// Only internal opt-in native builds expose the pilot; ordinary builds do not download anything.
export const guruPhonePilotEnabled = Constants.expoConfig?.extra?.guruPhoneVisionPilot === true;
const root = new Directory(Paths.cache, "in360view-guru-qwen-2b-r1");
const source = "https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/52d6c8ffea26cc873ac5ad116f8631268d7eb503/";
const pack = [
  {name:"Qwen3VL-2B-Instruct-Q4_K_M.gguf", bytes:1107409952, hash:"089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae"},
  {name:"mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf", bytes:445053216, hash:"f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82"},
] as const;
const files = () => pack.map(part => new File(root, part.name));
let active = false;

export function guruPhoneModelReady() {
  try { return guruPhonePilotEnabled && files().every((f,i) => f.exists && f.size === pack[i].bytes); }
  catch { return false; }
}

function clean(file: File) {
  try { if (file.exists) file.delete(); } catch { /* cache will be reclaimed by the OS */ }
}
function check(signal: AbortSignal) {
  if (signal.aborted) throw Error("Cancelled.");
}
async function verify(file: File, length: number, expected: string, signal: AbortSignal) {
  if (!file.exists || file.size !== length) throw Error("Incomplete model download. Try again on Wi-Fi.");
  const hash = sha256.create();
  const handle = file.open();
  try {
    for (let offset=0; offset<length;) {
      check(signal);
      const bytes=handle.readBytes(Math.min(4*1024*1024,length-offset));
      if (!bytes.length) throw Error("Could not read the model file.");
      hash.update(bytes);
      offset+=bytes.length;
      await new Promise(resolve => setTimeout(resolve,0));
    }
    if (bytesToHex(hash.digest()) !== expected) throw Error("Model verification failed. Try downloading again.");
  } finally { handle.close(); }
}

export async function installGuruPhoneModel(onProgress:(text:string)=>void, signal:AbortSignal) {
  if (!guruPhonePilotEnabled || active) throw Error("Guru pilot is unavailable or already busy.");
  active=true;
  try {
    if (guruPhoneModelReady()) return;
    const net = await getNetworkStateAsync();
    check(signal);
    if (net.type !== NetworkStateType.WIFI || !net.isConnected || net.isInternetReachable===false)
      throw Error("Connect to Wi-Fi to download the model once.");
    // Leave at least 1 GB beyond what is required for the remaining downloads.
    const missing = pack.reduce((size,p,i) => size+(files()[i].size===p.bytes?0:p.bytes),0);
    if (Paths.availableDiskSpace < missing+1_000_000_000) throw Error("Free up space for the model and keep 1 GB available for inspection photos.");
    root.create({idempotent:true, intermediates:true});
    const destination = files();
    for (const [index,part] of pack.entries()) {
      check(signal);
      const final = destination[index];
      if (final.exists && final.size===part.bytes) continue;
      clean(final);
      const partial = new File(root, part.name+".partial");
      clean(partial);
      const download = createDownloadResumable(source+part.name,partial.uri,{},event=>{
        if (!signal.aborted) onProgress("Downloading "+(index+1)+" of 2 · "+Math.min(100,Math.floor(event.totalBytesWritten*100/part.bytes))+"%");
      });
      const cancel=()=>{ void download.cancelAsync().catch(()=>{}); };
      signal.addEventListener("abort",cancel,{once:true});
      try {
        onProgress("Downloading "+(index+1)+" of 2…");
        const result = await download.downloadAsync();
        check(signal);
        if (result?.status !== 200) throw Error("Model download failed. Try again on Wi-Fi.");
        onProgress("Checking model file "+(index+1)+" of 2…");
        await verify(partial,part.bytes,part.hash,signal);
        check(signal);
        partial.move(final);
      } finally {
        signal.removeEventListener("abort",cancel);
        clean(new File(root,part.name+".partial"));
      }
    }
  } finally { active=false; }
}

export function removeGuruPhoneModel() {
  if (!guruPhonePilotEnabled || active) return false;
  for (const part of pack) {
    clean(new File(root,part.name));
    clean(new File(root,part.name+".partial"));
  }
  return !files().some(f=>f.exists);
}

export async function suggestGuruPhonePhoto(uri:string,width:number,height:number,room:string,items:readonly GuruRoomItem[],signal:AbortSignal) {
  if (!guruPhoneModelReady() || active) throw Error("The local model isn't ready.");
  if (!uri.startsWith("file://")) throw Error("Pick a photograph saved on this phone.");
  if (!guruCandidates(items).length) return;
  active=true;
  let context: Awaited<ReturnType<typeof import("llama.rn").initLlama>> | undefined;
  let temp: File | undefined;
  const stop=()=>{ void context?.stopCompletion().catch(()=>{}); };
  try {
    check(signal);
    const longest=Math.max(width,height);
    const actions=longest>768?[{resize:width>=height?{width:768}:{height:768}}]:[];
    const jpeg=await manipulateAsync(uri,actions,{compress:0.86,format:SaveFormat.JPEG,base64:true});
    if (jpeg.uri===uri || !jpeg.uri.startsWith("file://")) throw Error("Could not make the temporary photo.");
    temp=new File(jpeg.uri);
    clean(temp);
    if (!jpeg.base64) throw Error("Could not read the resized photo.");
    check(signal);
    const {initLlama}=await import("llama.rn");
    check(signal);
    const [model,projector]=files();
    context=await initLlama({model:model.uri,n_ctx:2048,n_batch:128,n_threads:3,n_gpu_layers:99,ctx_shift:false});
    check(signal);
    const enabled=await context.initMultimodal({path:projector.uri,use_gpu:true});
    if (!enabled || !(await context.getMultimodalSupport()).vision) throw Error("This phone could not load the vision model.");
    check(signal);
    signal.addEventListener("abort",stop,{once:true});
    const result=await context.completion({
      messages:[{role:"user",content:[{type:"text",text:guruPhotoPrompt(room,items)},{type:"image_url",image_url:{url:"data:image/jpeg;base64,"+jpeg.base64}}]}],
      n_predict:12,temperature:0,stop:["<|im_end|>","<|endoftext|>"],
    });
    check(signal);
    return parseGuruPhotoSuggestion(result.text,items);
  } finally {
    signal.removeEventListener("abort",stop);
    try { await context?.release(); } catch { /* don't block normal offline editing */ }
    if (temp) clean(temp);
    active=false;
  }
}
