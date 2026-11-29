export function CircularReportLogo({ url, footer = false }: { url?: string | null; footer?: boolean }) {
  return <div className={`flex aspect-square shrink-0 items-center justify-center rounded-full border border-ink-100 bg-white ${footer ? "w-12" : "w-full max-w-[280px] sm:w-[280px] print:w-[190px]"}`}>
    <img src={url ?? "/images/logo-wordmark.png"} alt={url ? "Report company logo" : "In360View"}
      className="h-[62%] w-[62%] object-contain" />
  </div>;
}
