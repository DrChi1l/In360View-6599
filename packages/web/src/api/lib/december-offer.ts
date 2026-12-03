/** One-time December 2026 campaign. UK clocks are on GMT throughout December. */
export function decemberOfferActive(now=new Date()){return now.getTime()>=Date.UTC(2026,11,1)&&now.getTime()<Date.UTC(2027,0,1);}
export const DECEMBER_OFFER_NOTE="December 2026 offer requested: 50% off first inventory with In360View. Confirm first-inventory eligibility before quoting.";
export function decemberOfferNotes(notes:string|null|undefined,requested:boolean,now=new Date()){
 const clean=notes?.trim()??"";
 if(!requested||!decemberOfferActive(now))return clean||null;
 return [DECEMBER_OFFER_NOTE,clean].filter(Boolean).join("\n").slice(0,2000);
}
