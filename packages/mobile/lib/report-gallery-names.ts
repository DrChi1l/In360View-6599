export function reportGalleryName(reportId:string){
 if(!/^[A-Za-z0-9_-]{1,80}$/.test(reportId))throw Error("Invalid report reference.");
 return "In360View "+reportId;
}

export function reportGalleryFilename(clientId:string){
 // The camera and the offline queue must agree on the same identity.
 const id=clientId.replace(/^offline-/,"");
 if(!/^[A-Za-z0-9-]{1,80}$/.test(id))throw Error("Invalid photo reference.");
 return id+".jpg";
}

export function propertyAlbumAddress(property?:{addressLine1?:string|null;postcode?:string|null}|null){
 return [property?.addressLine1,property?.postcode].filter(part=>part?.trim()).map(part=>part!.trim()).join(", ");
}

export function reportGalleryTitle(address?:string){
 const display=(address??"").replace(/[\p{Cc}\p{Cf}\p{Z}\s]+/gu," ").trim();
 // Limit by Unicode scalar, not UTF-16, and never fall back to an internal ID.
 return Array.from(display).slice(0,160).join("").trim()||"In360View inspection";
}
