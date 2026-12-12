import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { deepLinkToSubscriptions, finishTransaction, getAvailablePurchases, syncIOS, useIAP, type ProductSubscription, type Purchase } from "expo-iap";
import { Action, Line, Panel, Section } from "@/components/mobile-ui";
import { nativeBillingClient, type NativeTestCatalog } from "@/lib/native-billing";
import { isNativePlanSku, monthlyGoogleOffer, nativePlans, type NativePlanSku } from "../../web/src/shared/native-billing";

function offerFor(product:ProductSubscription) {
  if(!isNativePlanSku(product.id) || product.currency!=="GBP")return null;
  if(product.platform==="ios") {
    if(product.typeIOS!=="auto-renewable-subscription" || product.subscriptionPeriodUnitIOS!=="month" || String(product.subscriptionPeriodNumberIOS)!=="1" || !product.displayPrice)return null;
    return {price:product.displayPrice, token:null};
  }
  const offer=monthlyGoogleOffer(product.subscriptionOfferDetailsAndroid);
  const phases=offer?.pricingPhases.pricingPhaseList;
  const phase=phases?.[0];
  if(!offer||offer.installmentPlanDetails||phases?.length!==1||!phase||phase.billingPeriod!=="P1M"||phase.recurrenceMode!==1||phase.priceCurrencyCode!=="GBP"||!phase.formattedPrice)return null;
  return {price:phase.formattedPrice,token:offer.offerToken};
}

export default function NativeSubscriptionSandbox({catalog}:{catalog:NativeTestCatalog}) {
  const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false);
  const [verified,setVerified]=useState<NativePlanSku|null>(null);
  const [seen,setSeen]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const verifying=useRef(new Set<string>());
  const launching=useRef(false);
  const isIOS=Platform.OS==="ios";
  const enabled=isIOS?!!catalog.apple:Platform.OS==="android"&&!!catalog.google;
  const record=useCallback(async(purchase:Purchase)=>{
    if(!nativeBillingClient || !isNativePlanSku(purchase.productId) || purchase.store!==(isIOS?"apple":"google"))return false;
    setSeen(true);
    if(purchase.purchaseState!=="purchased"){
      setNote("The store has not completed this test payment. No access was granted.");return false;
    }
    if(verifying.current.has(purchase.id))return false;
    verifying.current.add(purchase.id);
    try{
      const response=isIOS
        ? await nativeBillingClient.verifyTestPurchase({provider:"apple",transactionId:purchase.id})
        : purchase.purchaseToken ? await nativeBillingClient.verifyTestPurchase({provider:"google",purchaseToken:purchase.purchaseToken}) : null;
      if(!response?.recorded||!isNativePlanSku(response.productId)){
        setNote("This test transaction could not be verified for your account.");return false;
      }
      // Google Play is acknowledged by the backend after the record is saved.
      if(isIOS)await finishTransaction({purchase,isConsumable:false});
      setVerified(response.productId);
      setNote("The store verified this sandbox subscription. No paid features were unlocked.");
      return true;
    } catch{
      setNote("Verification is incomplete. Try Restore test purchases before starting another.");
      return false;
    } finally{verifying.current.delete(purchase.id);}
  },[isIOS]);
  const store=useIAP({
    onPurchaseSuccess:p=>{void record(p).finally(()=>{launching.current=false;setBusy(false);});},
    onPurchaseError:e=>{launching.current=false;setBusy(false);setNote(e.code==="user-cancelled"?"Test purchase cancelled.":"The store couldn’t complete this test purchase.");},
  });
  const {connected,fetchProducts}=store;
  useEffect(()=>{
    if(!enabled||!connected)return;
    let current=true;
    void fetchProducts({skus:catalog.skus,type:"subs"}).catch(()=>{if(current)setNote("Could not load products from the store.");}).finally(()=>{if(current)setLoaded(true);});
    return ()=>{current=false;};
  },[enabled,connected,fetchProducts,catalog.skus]);
  async function restore() {
    if(!store.connected||launching.current)return;
    launching.current=true;setBusy(true);setNote("");
    try{
      if(isIOS)await syncIOS();
      const available=await getAvailablePurchases({onlyIncludeActiveItemsIOS:true});
      const matches=available.filter(p=>isNativePlanSku(p.productId));
      if(!matches.length)setNote("No current test purchases were found in this store account.");
      for(const purchase of matches)await record(purchase);
    } catch{setNote("Unable to restore test purchases.");}
    finally{launching.current=false;setBusy(false);}
  }
  async function buy(sku:NativePlanSku, token:string|null){
    if(!enabled||!store.connected||launching.current||seen)return;
    launching.current=true;setBusy(true);setNote("");
    try{
      const prior=await getAvailablePurchases({onlyIncludeActiveItemsIOS:true});
      if(prior.some(p=>isNativePlanSku(p.productId))){
        setSeen(true);setNote("There is already a store subscription. Restore it before testing another plan.");launching.current=false;setBusy(false);return;
      }
      if(isIOS&&catalog.apple) {
        await store.requestPurchase({type:"subs",request:{apple:{sku,appAccountToken:catalog.apple.appAccountToken,andDangerouslyFinishTransactionAutomatically:false,introductoryOfferEligibility:false}}});
      } else if(Platform.OS==="android"&&token&&catalog.google) {
        await store.requestPurchase({type:"subs",request:{google:{skus:[sku],obfuscatedAccountId:catalog.google.obfuscatedAccountId,subscriptionOffers:[{sku,offerToken:token}]}}});
      } else throw Error("Store setup incomplete.");
    } catch{
      launching.current=false;setBusy(false);
      setNote("The test checkout did not complete. Restore before trying again.");
    }
  }

  if(!enabled)return <Line>Store verification has not been configured for this platform.</Line>;
  return <>
    <Panel><Line>Sandbox only. Use a TestFlight sandbox account or an explicitly registered Google Play licence tester. Do not continue if the store dialog shows a real charge.</Line></Panel>
    {!store.connected&&<Panel><Line>Store isn’t connected.</Line><Action kind="secondary" label="Reconnect to store" onPress={()=>void store.reconnect().catch(()=>setNote("Unable to connect to the store."))}/></Panel>}
    {store.connected&&loaded&&!store.subscriptions.length&&<Line>The store did not return any configured subscription products.</Line>}
    {store.subscriptions.map(p=>{
      if(!isNativePlanSku(p.id)||!catalog.skus.includes(p.id))return null;
      const sku=p.id,offer=offerFor(p),plan=nativePlans[sku];
      if(!offer)return null;
      return <Panel key={sku}><Section title={plan.title}/><Line>{plan.included}</Line><Line>Test price: {offer.price} per month. Renews monthly unless cancelled in your store account.</Line><Action label="Test subscription" disabled={!store.connected||busy||seen} onPress={()=>void buy(sku,offer.token)}/></Panel>;
    })}
    {note&&<Panel><Line>{note}</Line></Panel>}
    <Action kind="secondary" label="Restore test purchases" disabled={!store.connected||busy} onPress={()=>void restore()}/>
    <Action kind="secondary" label="Manage store subscriptions" disabled={!isIOS&&!verified&&!seen} onPress={()=>void (async()=>{
      try {
        if(isIOS)await deepLinkToSubscriptions();
        else if(verified)await deepLinkToSubscriptions({packageNameAndroid:"uk.co.in360view.app",skuAndroid:verified});
        else setNote("Restore the test subscription first so we can open that plan in Google Play.");
      }catch{setNote("Open subscriptions from your store account to manage this test plan.");}
    })()}/>
  </>;
}
