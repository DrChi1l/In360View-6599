import {test,expect} from "bun:test";
import {keyboardOverlap,revealOffset,revealFocusedInput} from "../lib/keyboard-layout";
test("avoid double shrinking a resized Android window",()=>{expect(keyboardOverlap(800,500)).toBe(300);expect(keyboardOverlap(500,500)).toBe(0);expect(keyboardOverlap(800,null)).toBe(0);});
test("reveal an obscured focused field and preserve an already visible field",()=>{expect(revealOffset(100,470,60,80,500)).toBe(150);expect(revealOffset(100,200,60,80,500)).toBe(100);expect(revealOffset(100,90,60,80,500)).toBe(90);expect(revealOffset(0,90,600,80,500)).toBe(0);});

test("the host view measures while the native ScrollView ref only scrolls",()=>{
 const calls:number[]=[];
 const viewport={measureInWindow:(callback:(x:number,y:number,w:number,h:number)=>void)=>callback(0,80,390,620)};
 const field={measureInWindow:(callback:(x:number,y:number,w:number,h:number)=>void)=>callback(0,470,320,60)};
 const scrollView={scrollTo:(value:{y:number})=>calls.push(value.y)};
 revealFocusedInput(viewport,field,()=>true,()=>({offset:100,keyboardTop:500}),y=>scrollView.scrollTo({y}));
 expect(calls).toEqual([150]);
});
test("a native measurement completed after password blur does not scroll",()=>{
 let focused=true;
 const viewport={measureInWindow:(callback:(x:number,y:number,w:number,h:number)=>void)=>callback(0,80,390,620)};
 const field={measureInWindow:(callback:(x:number,y:number,w:number,h:number)=>void)=>{focused=false;callback(0,470,320,60);}};
 const scrollTo=()=>{throw Error("Stale field must not scroll");};
 expect(()=>revealFocusedInput(viewport,field,()=>focused,()=>({offset:100,keyboardTop:500}),scrollTo)).not.toThrow();
});
