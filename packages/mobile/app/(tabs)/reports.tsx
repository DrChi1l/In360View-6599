import { Redirect } from "expo-router";

// Legacy links land in Properties; each property keeps its inspection history.
export default function LegacyReports(){
 return <Redirect href="/(tabs)/explore"/>;
}
