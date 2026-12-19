// Original logo directions in a fixed projection. With the planes held still,
// each coloured stroke travels along its own orbit instead of flipping the logo.
export const orbitTracks = [
 {name:"blue",color:"#20AEC8",tilt:47,radius:44,depth:17,from:3.82,direction:-1,period:3650},
 {name:"yellow",color:"#E8A619",tilt:-31,radius:46,depth:16,from:3.06,direction:1,period:4200},
 {name:"red",color:"#E83C75",tilt:-19,radius:47,depth:18,from:2.94,direction:-1,period:4800},
] as const;

export function projectedOrbit(track:typeof orbitTracks[number],fraction:number){
 const rad=track.tilt*Math.PI/180, t=track.from+track.direction*2*Math.PI*fraction;
 const x=track.radius*Math.cos(t),y=track.depth*Math.sin(t);
 return [52+x*Math.cos(rad)-y*Math.sin(rad),52+x*Math.sin(rad)+y*Math.cos(rad)] as const;
}

export const brandOrbits = orbitTracks.map(track=>{
 const points=Array.from({length:161},(_,i)=>projectedOrbit(track,i/160));
 const length=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-points[i]![0],p[1]-points[i]![1]),0);
 return {...track, length,path:points.slice(0,-1).map(([x,y],i)=>(i?"L":"M")+x.toFixed(3)+" "+y.toFixed(3)).join(" ")+"Z"};
});


// Unlike three per-frame Animated loops, this clock makes no interaction
// handles. Only the small logo component updates; missed frames are skipped.
export function orbitOffsets(elapsedMs:number){
 return brandOrbits.map(orbit=>-orbit.length*((Math.max(0,elapsedMs)%orbit.period)/orbit.period));
}
type OrbitClock={now:()=>number;schedule:(fn:()=>void,delay:number)=>ReturnType<typeof setTimeout>;cancel:(id:ReturnType<typeof setTimeout>)=>void};
const defaultClock:OrbitClock={now:Date.now,schedule:setTimeout,cancel:clearTimeout};
export function startOrbitMotion(render:(offsets:number[])=>void,clock:OrbitClock=defaultClock){
 const started=clock.now();
 let live=true;
 let timer:ReturnType<typeof setTimeout>|undefined;
 const tick=()=>{
  if(!live)return;
  try{render(orbitOffsets(clock.now()-started));}catch{
   // A detached or unavailable native SVG is decorative, never a launch blocker.
   live=false;
   return;
  }
  if(live)timer=clock.schedule(tick,1000/30);
 };
 tick();
 return ()=>{live=false;if(timer!==undefined)clock.cancel(timer);};
}
