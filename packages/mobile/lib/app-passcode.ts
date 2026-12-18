/** This is a local workspace unlock code, not the account password. */
export function passcodeError(pin:string,confirmation?:string):string|undefined{
 if(!/^\d{6}$/.test(pin))return "Enter a six-digit In360View passcode.";
 if(confirmation!==undefined){
  if(/^(\d)\1{5}$/.test(pin)||["123456","654321","012345","987654","111222"].includes(pin))return "Choose a less predictable six-digit passcode.";
  if(pin!==confirmation)return "The passcodes do not match.";
 }
}
