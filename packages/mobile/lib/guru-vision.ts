import {requireOptionalNativeModule} from "expo";
import type {VisionLabel} from "./guru-photo-match";
const native=requireOptionalNativeModule<{classify(uri:string):Promise<VisionLabel[]>}>("GuruVision");
export const guruVisionAvailable=!!native;
export async function classifyPhoto(uri:string){if(!native)throw Error("On-device Guru recognition is unavailable on this build. Assign photos manually.");return native.classify(uri);}
