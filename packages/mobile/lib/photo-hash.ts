import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { hexDigest, MAX_ORIGINAL_HASH_BYTES } from "../../web/src/shared/photo-duplicate";
/** Bounded original fingerprint; if picker cannot expose source bytes the server's exact digest still applies. */
export async function originalPhotoHash(uri:string){
 try{
  const f=new File(uri);
  if(!f.size || f.size>MAX_ORIGINAL_HASH_BYTES)return null;
  const bytes=await f.bytes();
  if(!bytes.length||bytes.length>MAX_ORIGINAL_HASH_BYTES)return null;
  return hexDigest(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,bytes));
 }catch{return null;}
}
