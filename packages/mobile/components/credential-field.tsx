import {requireNativeView} from "expo";
import {Platform,type StyleProp,type ViewStyle} from "react-native";
import type {ComponentType,RefAttributes} from "react";

export type CredentialFormRef={readCredentials():Promise<{email:string;password:string}>;readFillDiagnostics():Promise<string>;blur():Promise<void>;clearPassword():Promise<void>;clearAll():Promise<void>};
type Props={
 register:boolean;emailLabel:string;passwordLabel:string;emailPlaceholder:string;passwordPlaceholder:string;
 textColor:string;mutedColor:string;borderColor:string;cardColor:string;darkKeyboard:boolean;
 showPasswordLabel:string;hidePasswordLabel:string;style:StyleProp<ViewStyle>;
 onReturn?:()=>void;onFieldFocus?:()=>void;
};
// Stable, paired UIKit fields are never used by Android or web. Credentials
// are read only at submit, not held in React state, persisted or logged.
export const CredentialForm=Platform.OS==="ios"
 ? requireNativeView<Props>("In360CredentialField") as ComponentType<Props&RefAttributes<CredentialFormRef>>
 : null;
