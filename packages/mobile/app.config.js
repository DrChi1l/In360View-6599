// Keep ordinary beta builds working when APNs/FCM credentials are not installed.
// Platform CI sets only its own flag, after that provider has been configured.
module.exports = ({config}) => {
 const ios = process.env.IN360VIEW_IOS_PUSH === "true";
 const googleFile = process.env.IN360VIEW_ANDROID_GOOGLE_SERVICES_FILE;
 const enabled = ios || Boolean(googleFile);
 return {
  ...config,
  extra:{...config.extra,nativePushEnabled:enabled,directApplePush:ios,directGooglePush:Boolean(googleFile)},
  android:{...config.android,adaptiveIcon:{...config.android?.adaptiveIcon, foregroundImage:"./assets/android-launcher-foreground.png",backgroundColor:"#ffffff"},...(googleFile?{googleServicesFile:googleFile}:{})},
  plugins:[...(config.plugins??[]),...(enabled?[["expo-notifications",{
   defaultChannel:"admin-updates",mode:ios?"production":"development",
  }]]:[])],
 };
};
