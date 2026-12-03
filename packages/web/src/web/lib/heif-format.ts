/** Recognise HEIF even when Windows supplies no MIME type. Exclude AVIF-only brands. */
export async function isHeifPhoto(file:Blob):Promise<boolean>{
 if(/^image\/(?:heic|heif)(?:-sequence)?$/i.test(file.type)||/\.(?:heic|heif|heics|heifs)$/i.test((file as File).name??""))return true;
 const bytes=new Uint8Array(await file.slice(0,128).arrayBuffer());
 if(bytes.length<16||String.fromCharCode(...bytes.slice(4,8))!=="ftyp")return false;
 const boxSize=new DataView(bytes.buffer).getUint32(0);
 const brands=new Set<string>();
 for(let i=8;i+4<=Math.min(bytes.length,boxSize);i+=4){if(i!==12)brands.add(String.fromCharCode(...bytes.slice(i,i+4)));}
 if(["heic","heix","hevc","hevx","heim","heis","hevm","hevs"].some(b=>brands.has(b)))return true;
 return !brands.has("avif")&&!brands.has("avis")&&(brands.has("mif1")||brands.has("msf1"));
}
