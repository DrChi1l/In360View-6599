import type {GuruPhotoSuggestion, GuruRoomItem} from "./guru-phone-routing";
// Metro uses the native sibling on iOS/Android and this inert module elsewhere.
export const guruPhonePilotEnabled = false;
export function guruPhoneModelReady():boolean { return false; }
export async function installGuruPhoneModel(_onProgress:(text:string)=>void, _signal:AbortSignal):Promise<void> { throw Error("Native pilot only."); }
export function removeGuruPhoneModel():boolean { return false; }
export async function suggestGuruPhonePhoto(_uri:string,_width:number,_height:number,_room:string,_items:readonly GuruRoomItem[],_signal:AbortSignal):Promise<GuruPhotoSuggestion> { return undefined; }
