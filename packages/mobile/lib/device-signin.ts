import {requireOptionalNativeModule} from "expo";
import {Platform} from "react-native";
type DeviceSignInModule={
 canEnroll():Promise<boolean>;
 hasGrant():Promise<boolean>;
 read():Promise<string|null>;
 save(grant:string):Promise<void>;
 remove():Promise<void>;
};
export const deviceSignIn=Platform.OS==="ios"?requireOptionalNativeModule<DeviceSignInModule>("In360DeviceSignIn"):null;
