import { useEffect } from "react";
export function usePublicSeo(title:string,description:string,path:string) {
 useEffect(()=>{
   const previous=document.title; document.title=title+" | In360View";
   const elements:[string,string,string][]=[
    ["meta[name=description]","content",description],
    ["meta[property='og:title']","content",title+" | In360View"],
    ["meta[property='og:description']","content",description],
    ["meta[property='og:url']","content","https://www.in360view.co.uk"+path],
    ["link[rel=canonical]","href","https://www.in360view.co.uk"+path],
   ];
   const cleanup=elements.map(([selector,attr,value])=>{
     let el=document.head.querySelector(selector);
     const existing=!!el;
     if(!el){el=document.createElement(selector.startsWith("link")?"link":"meta");if(selector.startsWith("link"))el.setAttribute("rel","canonical");else if(selector.includes("property"))el.setAttribute("property",selector.match(/'([^']+)'/)![1]);else el.setAttribute("name","description");document.head.append(el);}
     const old=el.getAttribute(attr);el.setAttribute(attr,value);
     return ()=>{if(!existing)el!.remove();else if(old===null)el!.removeAttribute(attr);else el!.setAttribute(attr,old);};
   });
   return ()=>{document.title=previous;cleanup.forEach(fn=>fn());};
 },[title,description,path]);
}
