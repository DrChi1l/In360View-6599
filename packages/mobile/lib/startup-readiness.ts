export type LaunchDestination="sign-in"|"dashboard"|"offline"|"link";
export type LaunchScreenState="ready"|"unavailable";
export function launchDestination(path:string,hasSession:boolean):LaunchDestination{
 if(path==="/offline")return "offline";
 if(path==="/sign-in"||(!hasSession&&path==="/"))return "sign-in";
 if(path==="/")return "dashboard";
 return "link";
}
export function launchState({navigation,language,icons,destination,screen,overdue}:{navigation:boolean;language:boolean;icons:boolean;destination:LaunchDestination;screen:LaunchScreenState|undefined;overdue:boolean}){
 if(navigation&&language&&icons&&(destination==="link"||screen==="ready"))return "ready";
 if(overdue||(navigation&&destination==="dashboard"&&screen==="unavailable"))return "recovery";
 return "loading";
}
