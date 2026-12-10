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
