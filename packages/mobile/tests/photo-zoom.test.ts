import {expect,test} from "bun:test";
import {PHOTO_ZOOM_FIT,PHOTO_ZOOM_MAX,PhotoZoomSession,clampPhotoZoom,photoZoomSwipe} from "../../web/src/shared/photo-zoom";

function viewer(){
 const session=new PhotoZoomSession();
 session.setGeometry({width:300,height:400,imageWidth:600,imageHeight:800});
 return session;
}
const p=(x:number,y:number)=>({x,y});

test("normal-scale gestures navigate and close only on the dominant axis",()=>{
 const s=viewer();
 s.update([p(180,200)]);s.update([p(90,205)]);
 expect(s.dragX).toBe(-90);
 expect(s.finish()).toBe("next");
 s.update([p(90,200)]);s.update([p(180,205)]);
 expect(s.finish()).toBe("previous");
 s.update([p(140,250)]);s.update([p(142,150)]);
 expect(s.finish()).toBe("close");
 expect(photoZoomSwipe(100,-85)).toBeNull();
 expect(photoZoomSwipe(5,100)).toBeNull();
});

test("pinches to magnify relative to the centroid and never navigate",()=>{
 const s=viewer();
 s.update([p(100,100)]);s.update([p(100,100),p(200,100)]);
 expect(s.update([p(50,100),p(250,100)])).toEqual({scale:2,x:0,y:100});
 s.update([p(250,100)]);s.update([p(160,30)]);
 expect(s.transform.x).toBe(-90);
 expect(s.transform.y).toBe(30);
 expect(s.finish()).toBeNull();
});

test("panning at any zoom clamps to contained image bounds",()=>{
 const s=viewer();
 s.setScale(2);
 s.update([p(150,200)]);s.update([p(999,999)]);
 expect(s.transform).toEqual({scale:2,x:150,y:200});
 expect(s.finish()).toBeNull();
 const landscape={width:300,height:400,imageWidth:1200,imageHeight:600};
 expect(clampPhotoZoom({scale:2,x:999,y:999},landscape)).toEqual({scale:2,x:150,y:0});
});

test("returning to fit in a pinch cannot swipe; next fit gesture can",()=>{
 const s=viewer();
 s.setScale(2);
 s.update([p(50,200),p(250,200)]);
 s.update([p(100,200),p(200,200)]);
 expect(s.transform).toEqual(PHOTO_ZOOM_FIT);
 s.update([p(100,200)]);s.update([p(10,200)]);
 expect(s.finish()).toBeNull();
 s.update([p(100,200)]);s.update([p(10,200)]);
 expect(s.finish()).toBe("next");
});

test("zoom buttons, trackpad focal zoom, cancellation and resetting photos",()=>{
 const s=viewer();
 expect(s.setScale(2,p(150,100))).toEqual({scale:2,x:0,y:100});
 expect(s.setScale(99).scale).toBe(PHOTO_ZOOM_MAX);
 expect(s.setScale(-7)).toEqual(PHOTO_ZOOM_FIT);
 s.update([p(160,200)]);s.update([p(40,200)]);
 s.cancel();
 expect(s.finish()).toBeNull();
 s.setScale(3);
 expect(s.reset()).toEqual(PHOTO_ZOOM_FIT);
});
