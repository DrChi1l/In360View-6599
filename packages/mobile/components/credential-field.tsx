import {requireNativeView} from "expo";
import {Platform,type StyleProp,type ViewStyle} from "react-native";
import type {ComponentType,RefAttributes} from "react";

export type CredentialFieldRef={readText():Promise<string>;focus():Promise<void>;blur():Promise<void>};
type Props={
 kind:"email"|"password"|"newPassword";
 fieldLabel:string;placeholder:string;placeholderColor:string;textColor:string;
 darkKeyboard:boolean;secure:boolean;style:StyleProp<ViewStyle>;
 onReturn?:()=>void;onFieldFocus?:()=>void;
};
// Native view is compiled in the existing private iOS build, never used by
// Android or web. It does not store credentials or emit text-change events.
export const CredentialField=Platform.OS==="ios"
 ? requireNativeView<Props>("In360CredentialField") as ComponentType<Props&RefAttributes<CredentialFieldRef>>
 : null;
