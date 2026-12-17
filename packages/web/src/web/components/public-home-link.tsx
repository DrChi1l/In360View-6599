import type { MouseEvent, ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useLang } from "../lib/i18n";

/** The public logo never sends signed-in visitors to the workspace by mistake. */
export function PublicHomeLink({ children, className, onNavigate }: {
  children: ReactNode;
  className?: string;
  onNavigate?: () => void;
}) {
  const [path] = useLocation();
  const { lang, language } = useLang();
  const atHome = path === "/" || path === "/welcome";
  const label = language === "ro" ? "In360View — Acasă" : lang === "es" ? "In360View — Inicio" : "In360View — Home";

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    onNavigate?.();
    if (!atHome) return;
    event.preventDefault();
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return <Link href={atHome ? `${path}#top` : "/welcome#top"} onClick={handleClick} aria-label={label} className={className}>{children}</Link>;
}
