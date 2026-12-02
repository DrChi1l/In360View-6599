export const mobileRedirect="in360view://auth/callback";
export const base64Url=(s:string)=>s.replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export function createPkceCallback(callback:string){
 const u=new URL(callback);
 if(u.protocol!=="in360view:"||u.host!=="auth"||u.pathname!=="/callback"||u.username||u.password||u.hash)throw Error("Unexpected sign-in callback. Start again.");
 if(u.searchParams.has("error")||u.searchParams.has("error_code"))throw Error("The sign-in provider could not complete authentication. Check provider configuration or try again.");
 const codes=u.searchParams.getAll("code");
 if(codes.length!==1||!codes[0]||codes[0].length>2048)throw Error("The sign-in code is missing. Start again.");
 return codes[0];
}
