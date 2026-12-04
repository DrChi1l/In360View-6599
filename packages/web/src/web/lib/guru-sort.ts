import {INVENTORY_ITEM_ALIASES} from "../../api/lib/guru-inventory-knowledge";
// Only map an unambiguous intended subject to an actual item in the current room.
const norm=(s:string)=>s.toLowerCase().trim().replace(/[^a-z0-9]+/g," ").trim();
const aliases:Record<string,string[]>={"flooring":["floor","floor coverings","floor covering","carpet","laminate","flooring"],"walls":["wall","walls","wall finish","wall covering"],"ceiling":["ceiling","ceilings"],"skirting":["skirting","skirting boards","skirting board"],"door":["door","doors","internal door","front door"],"window":["window","windows"],"light fitting":["light fitting","light fittings","lighting"],"radiator":["radiator","radiators","heating"],"socket":["socket","sockets","sockets and switches","switches and sockets"],"switch":["switch","switches","sockets and switches","switches and sockets"],"curtains blinds":["curtains","blinds","curtains blinds","window coverings"],"kitchen units":["kitchen units","kitchen cupboards","cupboards","units"],"worktop":["worktop","worktops","work surfaces","worksurfaces"],"toilet":["toilet","wc"],"basin":["basin","wash basin","washbasin"],"tiles grout":["tiles","tiling","tiles grout"]};
export function matchGuruItem(label:string,items:readonly {id:string;name:string}[]){
 const key=norm(label);if(!key||key==="other uncertain"||key==="room overview")return "";
 const exact=items.filter(i=>norm(i.name)===key);if(exact.length===1)return exact[0].id;if(exact.length>1)return "";
 const allowed=[...(aliases[key]??[]),...(INVENTORY_ITEM_ALIASES[key]??[])];
 const matches=items.filter(i=>allowed.includes(norm(i.name)));return matches.length===1?matches[0].id:"";
}
export function guruRoom(name:string):"General"|"Entrance / hallway"|"Living room"|"Kitchen"|"Bedroom"|"Bathroom"|"WC"|"Utility"|"Garden / exterior"|"Other"{
 const n=norm(name);if(/kitchen/.test(n))return "Kitchen";if(/bath|shower/.test(n))return "Bathroom";if(/bedroom/.test(n))return "Bedroom";if(/living|lounge|reception/.test(n))return "Living room";if(/hall|entrance/.test(n))return "Entrance / hallway";if(/utility/.test(n))return "Utility";if(/garden|exterior/.test(n))return "Garden / exterior";if(/\bwc\b|toilet/.test(n))return "WC";return "General";
}
