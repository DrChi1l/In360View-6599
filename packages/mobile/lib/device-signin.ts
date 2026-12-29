import {requireOptionalNativeModule} from "expo";
import {Platform} from "react-native";
export type DeviceReadResult=
 |{status:"ok";grant:string}
 |{status:"incorrect";remaining:number}
 |{status:"expired"|"locked"|"invalid"|"unavailable"};
type DeviceSignInModule={
 canEnroll():Promise<boolean>;
 hasGrant():Promise<boolean>;
 hasEnrollment():Promise<boolean>;
 hasBiometrics():Promise<boolean>;
 readWithPIN(pin:string):Promise<DeviceReadResult>;
 readWithBiometrics():Promise<DeviceReadResult>;
 saveWithPIN(grant:string,pin:string):Promise<void>;
 renewAfterPassword(grant:string):Promise<boolean>;
 suspend():Promise<void>;
 rotate(grant:string):Promise<void>;
 remove():Promise<void>;
};
export const deviceSignIn=(Platform.OS==="ios"||Platform.OS==="android")?requireOptionalNativeModule<DeviceSignInModule>("In360DeviceSignIn"):null;
