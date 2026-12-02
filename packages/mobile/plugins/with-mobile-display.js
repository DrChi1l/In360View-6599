const {withAndroidStyles}=require("expo/config-plugins");
module.exports=function withMobileDisplay(config){
 return withAndroidStyles(config,config=>{
  const styles=config.modResults.resources.style||[];
  for(const style of styles){
   if(style.$?.name!=="AppTheme")continue;
   const items=style.item||(style.item=[]);
   const old=items.find(i=>i.$?.name==="android:forceDarkAllowed");
   if(old)old._="false";else items.push({$:{name:"android:forceDarkAllowed"},_:"false"});
  }
  return config;
 });
};
