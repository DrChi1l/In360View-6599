/** Preserve the phone layout, including narrow iPad split-screen windows. */
export const roomyTabletSignIn=(isIPad:boolean,width:number)=>isIPad&&Number.isFinite(width)&&width>=700;
