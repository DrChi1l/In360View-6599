import { useState } from "react";
import { circularLogoSize } from "../../api/lib/logo-layout";
export function CircularReportLogo({ url, footer = false }: { url?: string | null; footer?: boolean }) {
  const [dimensions, setDimensions] = useState({ width: 68, height: 68 });
  return <div className={`flex aspect-square shrink-0 items-center justify-center rounded-full border border-ink-100 bg-white ${footer ? "w-12" : "w-full max-w-[280px] sm:w-[280px] print:w-[190px]"}`}>
    <img src={url ?? "/images/logo-wordmark.png"} alt={url ? "Report company logo" : "In360View"}
      onLoad={e => { const image = e.currentTarget; if(image.naturalWidth && image.naturalHeight) setDimensions(circularLogoSize(image.naturalWidth, image.naturalHeight, 100)); }}
      style={{ width: dimensions.width + "%", height: dimensions.height + "%" }} className="object-contain" />
  </div>;
}
