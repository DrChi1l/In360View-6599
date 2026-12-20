import {createContext,useContext,useRef,useState,useEffect,useCallback,useImperativeHandle,type ReactNode,type Ref} from "react";
import {Keyboard,Platform,ScrollView,TextInput,View,type ScrollViewProps,type TextInputProps,type KeyboardEvent} from "react-native";
import {recordNativeInteraction} from "@/lib/native-idle";
import {keyboardOverlap,revealFocusedInput} from "@/lib/keyboard-layout";
type FocusApi={focus:(input:TextInput|null)=>void;blur:(input:TextInput|null)=>void;reveal:()=>void};
const FocusContext=createContext<FocusApi|null>(null);
export function FocusInput(props:TextInputProps){
 const ref=useRef<TextInput>(null),focus=useContext(FocusContext);
 return <TextInput {...props} ref={ref} onChangeText={text=>{if(Platform.OS!=="web")recordNativeInteraction();props.onChangeText?.(text);}} onFocus={e=>{focus?.focus(ref.current);props.onFocus?.(e);}} onBlur={e=>{focus?.blur(ref.current);props.onBlur?.(e);}} onContentSizeChange={e=>{props.onContentSizeChange?.(e);if(ref.current?.isFocused())focus?.reveal();}}/>;
}
export function KeyboardScroll({children,footer,externalScrollRef,...props}:ScrollViewProps&{footer?:ReactNode;externalScrollRef?:Ref<ScrollView>}){
 const scroll=useRef<ScrollView>(null),viewport=useRef<View>(null),focused=useRef<TextInput|null>(null);
 useImperativeHandle(externalScrollRef,()=>scroll.current!,[]);
 const offset=useRef(0),keyboardTop=useRef<number|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [inset,setInset]=useState(0);
 const reveal=useCallback(()=>{
  if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>{
   const field=focused.current,view=viewport.current,scroller=scroll.current;
   if(!field?.isFocused()||!view||!scroller)return;
   // React Native's ScrollView ref scrolls, but the host View owns window measurement.
   revealFocusedInput(view,field,()=>focused.current===field&&field.isFocused(),()=>({
    offset:offset.current,keyboardTop:keyboardTop.current,
   }),target=>scroller.scrollTo({y:target,animated:false}));
  },70);
 },[]);
 const update=useCallback(()=>{
  viewport.current?.measureInWindow((_x,y,_w,h)=>{
   if(h>0){const next=keyboardOverlap(y+h,keyboardTop.current);setInset(old=>old===next?old:next);}
   reveal();
  });
 },[reveal]);
 useEffect(()=>{
  const show=(event:KeyboardEvent)=>{keyboardTop.current=event.endCoordinates.screenY;update();};
  const hide=()=>{keyboardTop.current=null;setInset(0);};
  const subs=[Keyboard.addListener("keyboardDidShow",show),Keyboard.addListener("keyboardDidHide",hide)];
  if(Platform.OS==="ios"){subs.push(Keyboard.addListener("keyboardWillShow",show),Keyboard.addListener("keyboardWillHide",hide));}
  return()=>{subs.forEach(s=>s.remove());if(timer.current)clearTimeout(timer.current);};
 },[update]);
 useEffect(()=>{reveal();},[inset,reveal]);
 return <FocusContext.Provider value={{focus:input=>{focused.current=input;const metrics=Keyboard.metrics?.();if(metrics)keyboardTop.current=metrics.screenY;update();},blur:input=>{if(focused.current===input)focused.current=null;},reveal}}>
 <View ref={viewport} collapsable={false} style={{flex:1,paddingBottom:inset}} onLayout={update}>
 <ScrollView {...props} ref={scroll} style={[{flex:1},props.style]} automaticallyAdjustKeyboardInsets={false} keyboardShouldPersistTaps={props.keyboardShouldPersistTaps??"handled"} keyboardDismissMode={props.keyboardDismissMode??(Platform.OS==="ios"?"interactive":"on-drag")} scrollEventThrottle={16} onLayout={event=>{props.onLayout?.(event);reveal();}} onScroll={event=>{offset.current=event.nativeEvent.contentOffset.y;props.onScroll?.(event);}}>{children}</ScrollView>{footer}
 </View></FocusContext.Provider>;
}
