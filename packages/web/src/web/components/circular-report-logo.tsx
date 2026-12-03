/** Preserve the uploaded artwork without a badge, outline, crop or forced shape. */
export function CircularReportLogo({url,footer=false}:{url?:string|null;footer?:boolean}){
 return <img src={url??"/images/logo-wordmark.png"} alt={url?"Report company logo":"In360View"} className={footer?"h-9 max-w-[120px] object-contain":"h-24 w-auto max-w-[240px] object-contain sm:h-28 print:h-20"} />;
}
