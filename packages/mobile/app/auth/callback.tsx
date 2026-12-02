import {useRouter} from "expo-router";
import {Screen,Panel,Line,Action} from "@/components/mobile-ui";
export default function AuthCallback(){const router=useRouter();return <Screen compact title="Sign in"><Panel><Line>Return to the sign-in screen if the authentication session has closed.</Line><Action label="Return to sign in" onPress={()=>router.replace("/sign-in")}/></Panel></Screen>;}
