/** Only decorative overlays on the existing homepage photograph. */
export function isChristmasSeason(now = new Date()) {
  const month = now.getUTCMonth(), day = now.getUTCDate();
  return (month === 10 && day === 30) || month === 11 || (month === 0 && day <= 6);
}
const flakes=Array.from({length:112},(_,i)=>{
  const duration=14+(i*7%13);
  return {
    x: ((i*37.37+3)%100),
    size: [6,8,11,14,18,22,9,12][i%8],
    duration, delay: -duration*((i*0.61803398875)%1),
    opacity: .78+(i%5)*.055,
  };
});
/** Original inline vector artwork, with four leaping reindeer pulling Santa's sleigh. */
function SantaSleigh(){
 return <svg viewBox="0 0 560 135" className="christmas-sleigh-art" fill="none" focusable="false">
  <g stroke="#f5d18a" strokeWidth="1.6" opacity=".9">
    <path d="M130 78 Q205 89 260 58 T390 46 T530 33"/>
    <path d="M130 83 Q205 94 260 63 T390 51 T530 38"/>
  </g>
  <g className="christmas-sleigh-santa">
    <path d="M23 68Q14 49 25 40L48 46 63 77Z" fill="#d8b27a" stroke="#775234" strokeWidth="2"/>
    <path d="M31 37l15 5 6 13-22-4z" fill="#c59c64"/>
    <rect x="34" y="58" width="19" height="17" rx="2" fill="#24705b"/><path d="M43 58v17m-9-8h19" stroke="#efd08f" strokeWidth="3"/>
    <path d="M61 78Q52 52 65 39Q82 26 96 45L108 77" fill="#b92538" stroke="#7b1526" strokeWidth="2"/>
    <path d="M75 58Q89 48 105 62L123 68" stroke="#b92538" strokeWidth="11" strokeLinecap="round"/><path d="M120 68l8 2" stroke="#f7f3e7" strokeWidth="8" strokeLinecap="round"/>
    <circle cx="80" cy="29" r="13" fill="#efc19d"/>
    <path d="M67 28Q62 49 80 52Q96 46 94 32Q89 38 80 36Q72 35 67 28Z" fill="#fff9ec"/>
    <path d="M64 24Q65 5 83 8L104 20 96 24Z" fill="#c82d3e" stroke="#861d2e" strokeWidth="1.5"/>
    <path d="M64 25Q79 20 96 25" stroke="#fff9ec" strokeWidth="7" strokeLinecap="round"/><circle cx="105" cy="21" r="5" fill="#fff9ec"/><circle cx="87" cy="29" r="1.5" fill="#39272a"/>
    <path d="M12 68Q37 87 60 74L116 74Q135 75 141 59Q149 80 132 96Q93 108 40 98Q19 93 12 68Z" fill="#b72a39" stroke="#f0c775" strokeWidth="3"/>
    <path d="M20 80Q70 101 132 84" stroke="#e6ad62" strokeWidth="2"/>
    <path d="M42 100l-4 12m76-13 4 13M12 112Q27 123 73 121L132 121Q154 119 155 106" stroke="#f2cf88" strokeWidth="4" strokeLinecap="round"/>
  </g>
  {[0,1,2,3].map(i=><g key={i} transform={`translate(${164+i*93} ${27-i*5}) scale(.82)`}>
    <path d="M13 41Q0 25 3 22Q14 26 19 34" fill="#b78b66" stroke="#573e35" strokeWidth="1.8"/>
    <ellipse cx="36" cy="41" rx="27" ry="13" transform="rotate(-10 36 41)" fill="#a77b55" stroke="#573e35" strokeWidth="1.8"/>
    <path d="M48 39Q52 24 60 12L71 17 64 39Z" fill="#a77b55" stroke="#573e35" strokeWidth="1.8"/>
    <path d="M58 15l-6-12 13 7" fill="#ae805a" stroke="#573e35" strokeWidth="1.6"/>
    <path d="M60 12Q72 4 80 15L88 20Q87 28 72 26L63 23Z" fill="#b88a65" stroke="#573e35" strokeWidth="1.8"/>
    <circle cx="76" cy="16" r="1.8" fill="#29252a"/><circle cx="87" cy="21" r={i===3?3.5:2.5} fill={i===3?"#f14d50":"#352a2b"}/>
    <path d="M64 9L60-2 51-13M60-2l8-10M55-7l-9 0M73 9L75-4 83-15M75-4l-7-8M80-10l9 0" stroke="#e1c49a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M57 28l12 6" stroke="#c82e40" strokeWidth="5"/><circle cx="63" cy="35" r="3" fill="#f3ce7f"/>
    <g className="christmas-reindeer-legs" stroke="#a77b55" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 48L7 59 -8 53M28 49l-2 14-13 5M48 46l16 11 13-6M54 44l12 4 14-8"/>
    </g>
    <path d="M-8 53l-4-1M13 68l-4 2M77 51l5-2M80 40l4-2" stroke="#49352b" strokeWidth="4" strokeLinecap="round"/>
    <path d="M16 34Q34 30 50 34" stroke="#e8c088" strokeWidth="1.5"/>
  </g>)}
 </svg>;
}
export function ChristmasHeroDecor(){
 if(!isChristmasSeason())return null;
 return <div aria-hidden="true" className="christmas-hero-decor">
  <div className="christmas-flight"><SantaSleigh/></div>
  {flakes.map((f,i)=><svg key={i} className={`christmas-flake ${i>=76?"christmas-flake-extra":""}`} style={{left:`${f.x}%`,width:f.size,height:f.size,animationDuration:`${f.duration}s`,animationDelay:`${f.delay}s`,opacity:f.opacity}} viewBox="0 0 24 24" fill="none" focusable="false">
    <path d="M12 1v22 M2.47 6.5l19.06 11 M2.47 17.5l19.06-11 M8 3l4 4 4-4 M8 21l4-4 4 4 M2.8 11l5.5-1.5L6.8 4 M21.2 13l-5.5 1.5 1.5 5.5 M2.8 13l5.5 1.5L6.8 20 M21.2 11l-5.5-1.5 1.5-5.5" stroke="#ffffff" strokeWidth={i%4===0?1.8:2} strokeLinecap="round" strokeLinejoin="round"/>
  </svg>)}
 </div>;
}
