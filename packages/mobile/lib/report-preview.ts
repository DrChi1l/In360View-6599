import {requireOptionalNativeModule} from "expo";
import {Platform} from "react-native";

const preview=(Platform.OS==="ios"||Platform.OS==="android")
 ? requireOptionalNativeModule<{openLocalPdf(uri:string):Promise<boolean>}>("In360ReportPreview")
 : null;

export const hasLocalReportPreview=!!preview;

export async function openLocalReportPreview(uri:string){
 if(!preview||!await preview.openLocalPdf(uri))throw Error("The in-app PDF viewer could not open. Use Download / share PDF to save a copy.");
}
