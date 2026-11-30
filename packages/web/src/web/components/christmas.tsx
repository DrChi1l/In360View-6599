import { Snowflake } from "lucide-react";
import { useCopy } from "../lib/i18n";

/** UK winter dates are UTC. Seasonal styling is automatically retired after 6 January. */
export function isChristmasSeason(now = new Date()) {
  const month = now.getUTCMonth(), day = now.getUTCDate();
  return (month === 10 && day === 30) || month === 11 || (month === 0 && day <= 6);
}
const GREETING = {
  en: { title: "Merry Christmas from In360View", message: "Wishing you a wonderful festive season and a happy New Year." },
  es: { title: "Feliz Navidad de parte de In360View", message: "Les deseamos unas felices fiestas y un próspero Año Nuevo." },
};
export function ChristmasGreeting({ compact = false }: { compact?: boolean }) {
  const c = useCopy(GREETING);
  if (!isChristmasSeason()) return null;
  return <div className={`christmas-greeting ${compact ? "christmas-greeting-compact" : ""}`}>
    <Snowflake aria-hidden="true" className="christmas-greeting-icon" />
    <div><span className="font-semibold">{c.title}</span>{!compact && <span className="christmas-greeting-message">{c.message}</span>}</div>
    <Snowflake aria-hidden="true" className="christmas-greeting-icon" />
  </div>;
}
const snow = [
  [3,12,3,15,0],[8,36,5,19,4],[13,5,3,23,10],[17,67,4,18,8],[22,24,2,14,7],[27,88,4,22,17],
  [32,14,2,20,5],[37,52,3,17,10],[42,77,2,24,14],[48,7,4,16,6],[53,45,3,21,10],[59,83,2,19,12],
  [64,22,3,17,3],[69,68,5,25,7],[74,4,3,19,5],[79,39,2,16,10],[84,87,4,21,13],[89,17,5,20,8],
  [94,55,3,17,6],[98,3,2,15,9],
];
export function ChristmasHeroDecor() {
  if (!isChristmasSeason()) return null;
  return <div aria-hidden="true" className="christmas-hero-decor">
    <svg className="christmas-branch christmas-branch-left" viewBox="0 0 220 145" fill="none" focusable="false">
      <path d="M-12 8C53 14 108 45 153 99M25 0C80 8 148 36 209 45M-5 30C16 63 38 88 71 127" stroke="#1b493e" strokeWidth="9" strokeLinecap="round"/>
      {Array.from({length:12},(_,i)=>{const x=8+i*12,y=7+i*i*.55;return <g key={i} strokeLinecap="round"><path d={`M${x} ${y} l-24 28 M${x} ${y} l24 -12 M${x} ${y} l-7 36 M${x} ${y} l33 4`} stroke={i%2?"#3b7662":"#24604d"} strokeWidth="3"/><path d={`M${x} ${y} l-14 23 M${x} ${y} l20 -5`} stroke="#8cbaa3" strokeWidth="1.5" opacity=".65"/></g>;})}
      <path d="M8 20C57 46 108 56 170 87" stroke="#d9b873" strokeWidth="1.2" opacity=".85"/>
      {[[24,27],[53,41],[83,51],[113,63],[149,78]].map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="6" fill="#d9b873" opacity=".15"/><circle cx={x} cy={y} r="2.8" fill="#ffe2a0"/></g>)}
      <g fill="#a33c4a"><circle cx="45" cy="66" r="5"/><circle cx="55" cy="71" r="4"/><circle cx="51" cy="60" r="4"/></g>
      <path d="M85 53v19" stroke="#d9b873" strokeWidth="1.4"/><circle cx="85" cy="85" r="13" fill="#b38d53"/><path d="M75 79q10-6 20 0" stroke="#ffe2a0" strokeWidth="1.5"/>
    </svg>
    <svg className="christmas-branch christmas-branch-right" viewBox="0 0 220 145" fill="none" focusable="false">
      <path d="M-12 8C53 14 108 45 153 99M25 0C80 8 148 36 209 45M-5 30C16 63 38 88 71 127" stroke="#1b493e" strokeWidth="9" strokeLinecap="round"/>
      {Array.from({length:12},(_,i)=>{const x=8+i*12,y=7+i*i*.55;return <g key={i} strokeLinecap="round"><path d={`M${x} ${y} l-24 28 M${x} ${y} l24 -12 M${x} ${y} l-7 36 M${x} ${y} l33 4`} stroke={i%2?"#3b7662":"#24604d"} strokeWidth="3"/><path d={`M${x} ${y} l-14 23 M${x} ${y} l20 -5`} stroke="#8cbaa3" strokeWidth="1.5" opacity=".65"/></g>;})}
      <path d="M8 20C57 46 108 56 170 87" stroke="#d9b873" strokeWidth="1.2" opacity=".85"/>
      {[[24,27],[53,41],[83,51],[113,63],[149,78]].map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="6" fill="#d9b873" opacity=".15"/><circle cx={x} cy={y} r="2.8" fill="#ffe2a0"/></g>)}
      <g fill="#a33c4a"><circle cx="45" cy="66" r="5"/><circle cx="55" cy="71" r="4"/><circle cx="51" cy="60" r="4"/></g>
      <path d="M85 53v19" stroke="#d9b873" strokeWidth="1.4"/><circle cx="85" cy="85" r="13" fill="#a33c4a"/><path d="M75 79q10-6 20 0" stroke="#e8b1a2" strokeWidth="1.5"/>
    </svg>
    {snow.map(([x,y,size,duration,delay],i)=><span key={i} className="christmas-snow" style={{left:`${x}%`,top:`${y}%`,width:size,height:size,animationDuration:`${duration}s`,animationDelay:`-${delay}s`}} />)}
  </div>;
}
