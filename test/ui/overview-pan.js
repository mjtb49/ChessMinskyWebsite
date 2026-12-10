import assert from "node:assert/strict";
import test from "node:test";
import {drawOverview} from "../../src/viewer/board-overview.js";

function replaceGlobal(t,name,replacement){
  const original=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value:replacement,configurable:true});
  t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else delete globalThis[name];});
}

test("the overview reuses nearby paths, positions labels live, and rebuilds on zoom or state change",t=>{
  let built=0;
  class Path {
    constructor(){built++;}
    rect(){} moveTo(){} lineTo(){}
  }
  replaceGlobal(t,"Path2D",Path);
  const context={save(){},restore(){},translate(){},stroke(){},fill(){},getTransform:()=>({a:1}),
    fillText(label,x,y){painted.push([label,x,y,this.fillStyle]);}};
  const template={source:"state_caps/inc_state_top.txt",width:40,height:30,fillColor:"white"};
  const state=[0,7,0,39,0,29],painted=[];
  const store={manifest:{states:[state],lines:[],overview:{components:[[0,0,0,[0]]]}},templates:[template]};
  function draw(x,scale,activeState) {
    const deferred=[];
    drawOverview({store,context,camera:{x,y:0,scale},bounds:{minX:x-100,maxX:x+100,minY:-100,maxY:100},activeState,
      stateInfo:new Map([[0,state]]),boardToScreen:(wx,wy)=>[(wx-x)*scale,-wy*scale],
      drawOverviewLabel:(lines,sx,sy,active)=>painted.push([lines,sx,sy,active])},deferred);
    for (const paint of deferred) paint();
  }
  draw(0,1,0);const first=built;
  draw(3,1,0);
  assert.equal(built,first);
  assert.deepEqual(painted.slice(2),[[["State 7","INC State Top"],17,-15,true],["7",16.5,-32.5,"#d59120"]]);
  draw(3,1,null);assert.ok(built>first);
  assert.equal(painted.at(-1)[3],"rgba(244,234,217,.78)");
  const inactive=built;draw(3,.8,null);assert.ok(built>inactive);
  const zoomed=built;draw(120,.8,null);assert.ok(built>zoomed);
});

test("a dense overview reuses one raster across pans, redraws at the new DPI, and bounds its allocation",t=>{
  let ratio=1;
  const images=[],copies=[];
  class Path { rect(){} moveTo(){} lineTo(){} }
  class Image {
    constructor(width,height){this.width=width;this.height=height;images.push(this);}
    getContext(){return {setTransform(){},fill(){},stroke(){}};}
  }
  replaceGlobal(t,"Path2D",Path);
  replaceGlobal(t,"OffscreenCanvas",Image);
  const context={save(){},restore(){},translate(){},fill(){},stroke(){},
    getTransform:()=>({a:ratio}),drawImage:(...args)=>copies.push(args)};
  const components=Array.from({length:600},(_,x)=>[0,x,0]);
  const store={manifest:{overview:{components},lines:[]},templates:[{source:"state_caps/inc_state_top.txt",width:1,height:1}]};
  function draw(x,radius){
    drawOverview({store,context,camera:{x,y:0,scale:1},bounds:{minX:x-radius,maxX:x+radius,minY:-100,maxY:100},activeState:0,
      boardToScreen:(wx,wy)=>[500+wx-x,100-wy]},[]);
  }
  draw(300,400);draw(308,400);
  assert.equal(images.length,1);
  assert.equal(copies.length,2);
  assert.equal(copies[1][0],copies[0][0]);
  ratio=2;
  draw(308,400);
  assert.equal(images.length,2);
  assert.ok(images[1].width>=2*images[0].width-1);
  draw(308,20000);
  assert.equal(images.length,2);
  assert.equal(copies.length,3,"the larger view uses vector geometry");
});
