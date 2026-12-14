import {expect,test} from "bun:test";
import {brandOrbits,orbitTracks,projectedOrbit} from "../lib/brand-orbit-motion";

test("three individual paths loop in the logo's original planes",()=>{
 expect(orbitTracks.map(o=>[o.name,o.tilt,o.direction])).toEqual([
  ["blue",47,-1],["yellow",-31,1],["red",-19,-1],
 ]);
 const [blue,yellow,red]=orbitTracks;
 expect(projectedOrbit(blue,.35)[1]).toBeGreaterThan(projectedOrbit(blue,0)[1]);
 expect(projectedOrbit(yellow,.3)[1]).toBeLessThan(projectedOrbit(yellow,0)[1]);
 expect(projectedOrbit(red,.1)[1]).toBeGreaterThan(projectedOrbit(red,0)[1]);
 for(const track of brandOrbits){
  expect(track.path.startsWith("M")).toBe(true);
  expect(track.path.endsWith("Z")).toBe(true);
  expect(track.length).toBeGreaterThan(190);
  for(let i=0;i<=160;i++) for(const value of projectedOrbit(track,i/160)) {
   expect(value).toBeGreaterThan(2);
   expect(value).toBeLessThan(102);
  }
  const start=projectedOrbit(track,0),end=projectedOrbit(track,1);
  expect(Math.hypot(start[0]-end[0],start[1]-end[1])).toBeLessThan(.00001);
 }
});
