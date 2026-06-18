// ================================================================
//  kitchen3d.js — Full Kitchen Simulator
//  Walk Inside · Redesign with Drag & Drop · Add New Items
//  G.F. Kitchen 16'-9" × 6'-9" — Studio M, Bathinda
// ================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

/* ═══════════════════════════════════════════════════════════════
   §1  DIMENSIONS  (exact from floor plan PDF)
   ═══════════════════════════════════════════════════════════════ */
const FT=0.3048, IN=0.0254;
const f=(ft,inc=0)=>ft*FT+inc*IN;

const RW=f(6,9), RD=f(16,9), WH=f(10), WT=0.12;
const CH=f(2,10), CTH=.038, CD=f(2), TK=f(0,4), TKD=f(0,3);
const UH=f(2,6), UBY=f(4,6), UD=f(1,2);
const FR_W=f(2,6), FR_D=f(2), FR_H=f(6);
const TU_W=f(2,3), TU_D=f(2), TU_H=f(7);
const RS_W=f(2);
const RC_LEN=f(12,9), SK_W=f(4,9);
const RC_Z0=FR_D, RC_Z1=RC_Z0+RC_LEN;
const SK_Z0=RD-CD;

/* ═══════════════════════════════════════════════════════════════
   §2  STATE
   ═══════════════════════════════════════════════════════════════ */
let scene,camera,renderer,clock;
let fpCtrl,orbCtrl;
let mode='walk';
const items=[];
let hovered=null, selected=null, dragging=false;
const dragOff=new THREE.Vector3();
const ray=new THREE.Raycaster();
const mpt=new THREE.Vector2();
const gndPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
const keys={};
const EYE=f(5,6), PR=.2, SPD=2.8;
let ceilMesh=null; const wallMeshes=[];
let gridGroup=null, gridOn=true;
const GSNAP=FT/2;
let placing=false, placeCat=null, ghost=null;
let activeCategory='appliances';
let viewIs3D=false;
const CAT_LOOKUP={};

/* ═══════════════════════════════════════════════════════════════
   §3  TEXTURES
   ═══════════════════════════════════════════════════════════════ */
function mkTex(sz,fn){
  const c=document.createElement('canvas');c.width=c.height=sz;
  fn(c.getContext('2d'),sz);
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return t;
}
const tFloor=mkTex(512,(x,s)=>{
  x.fillStyle='#c5b9a5';x.fillRect(0,0,s,s);
  const n=6,g=3,tw=s/n;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
    x.fillStyle=(r+c)%2?'#bfb49e':'#d2c7b5';
    x.fillRect(c*tw+g,r*tw+g,tw-2*g,tw-2*g);
  }
});tFloor.repeat.set(4,10);

const tGranite=mkTex(512,(x,s)=>{
  x.fillStyle='#282830';x.fillRect(0,0,s,s);
  for(let i=0;i<12000;i++){
    x.fillStyle=['#444','#555','#393940','#4a4a52'][i%4];
    x.globalAlpha=Math.random()*.35+.1;
    const sz=Math.random()*2.5+.4;
    x.fillRect(Math.random()*s,Math.random()*s,sz,sz);
  }x.globalAlpha=1;
});

const tWood=mkTex(512,(x,s)=>{
  x.fillStyle='#6e4c1e';x.fillRect(0,0,s,s);
  for(let y=0;y<s;y+=2){
    x.strokeStyle='#4a3210';x.globalAlpha=Math.random()*.13+.03;
    x.lineWidth=Math.random()*1.8+.4;
    x.beginPath();x.moveTo(0,y);
    for(let px=0;px<s;px+=6)x.lineTo(px,y+Math.sin((px+y)*.02)*4);
    x.stroke();
  }x.globalAlpha=1;
});

const tTile=mkTex(256,(x,s)=>{
  x.fillStyle='#e2ddd6';x.fillRect(0,0,s,s);
  const tw=s/4,th=s/8;
  for(let r=0;r<8;r++){const off=r%2?tw/2:0;
    for(let c=-1;c<5;c++){x.strokeStyle='#cbc5bc';x.lineWidth=1.2;
      x.strokeRect(c*tw+off+.5,r*th+.5,tw-1,th-1);
  }}
});tTile.repeat.set(3,2);

/* ═══════════════════════════════════════════════════════════════
   §4  MATERIALS
   ═══════════════════════════════════════════════════════════════ */
const M={};
function initMats(){
  M.floor=new THREE.MeshStandardMaterial({map:tFloor,roughness:.5,metalness:.04});
  M.wall=new THREE.MeshStandardMaterial({color:0xf0ebe2,roughness:.82});
  M.wallGhost=new THREE.MeshStandardMaterial({color:0xf0ebe2,roughness:.82,transparent:true,opacity:.12});
  M.ceil=new THREE.MeshStandardMaterial({color:0xfafafa,roughness:.88});
  M.ctr=new THREE.MeshStandardMaterial({map:tGranite,roughness:.2,metalness:.12});
  M.cab=new THREE.MeshStandardMaterial({map:tWood,roughness:.52,metalness:.04});
  M.tkick=new THREE.MeshStandardMaterial({color:0x28201a,roughness:.7});
  M.ucab=new THREE.MeshStandardMaterial({color:0x7c5c24,roughness:.48,metalness:.04});
  M.bspl=new THREE.MeshStandardMaterial({map:tTile,roughness:.45,metalness:.04});
  M.steel=new THREE.MeshStandardMaterial({color:0xc8c8d0,roughness:.15,metalness:.88});
  M.steelD=new THREE.MeshStandardMaterial({color:0xd4d4dc,roughness:.1,metalness:.92});
  M.hndl=new THREE.MeshStandardMaterial({color:0xe0e0e8,roughness:.06,metalness:.95});
  M.tunit=new THREE.MeshStandardMaterial({color:0x6a4e1e,roughness:.48,metalness:.04});
  M.rshut=new THREE.MeshStandardMaterial({color:0x78889a,roughness:.28,metalness:.58});
  M.hob=new THREE.MeshStandardMaterial({color:0x141418,roughness:.06,metalness:.28});
  M.ring=new THREE.MeshStandardMaterial({color:0x404048,roughness:.25,metalness:.7});
  M.grate=new THREE.MeshStandardMaterial({color:0x262630,roughness:.35,metalness:.75});
  M.sink=new THREE.MeshStandardMaterial({color:0xb0b0b8,roughness:.1,metalness:.88,side:THREE.DoubleSide});
  M.faucet=new THREE.MeshStandardMaterial({color:0xd8d8e0,roughness:.05,metalness:.96});
  M.glass=new THREE.MeshStandardMaterial({color:0x99ccee,roughness:.04,metalness:.08,transparent:true,opacity:.2});
  M.door=new THREE.MeshStandardMaterial({color:0x5a4220,roughness:.5,metalness:.04});
  M.white=new THREE.MeshStandardMaterial({color:0xf8f8f8,roughness:.4,metalness:.05});
  M.black=new THREE.MeshStandardMaterial({color:0x1a1a20,roughness:.15,metalness:.2});
  M.terra=new THREE.MeshStandardMaterial({color:0xc06030,roughness:.65,metalness:.05});
  M.green=new THREE.MeshStandardMaterial({color:0x2a8040,roughness:.7,metalness:.05});
  M.red=new THREE.MeshStandardMaterial({color:0xcc3333,roughness:.5,metalness:.1});
  M.blue=new THREE.MeshStandardMaterial({color:0x3366aa,roughness:.5,metalness:.1});
  M.wood2=new THREE.MeshStandardMaterial({color:0x8b6832,roughness:.55,metalness:.04});
  M.plastic=new THREE.MeshStandardMaterial({color:0x444450,roughness:.4,metalness:.08});
}

/* ═══════════════════════════════════════════════════════════════
   §5  HELPERS
   ═══════════════════════════════════════════════════════════════ */
const $=id=>document.getElementById(id);
const bx=(w,h,d,m)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
const cyl=(r,h,m,s=16)=>new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,s),m);
function shad(m,c=true,r=false){m.castShadow=c;m.receiveShadow=r;return m}

function reg(grp,name,col,dim,builtIn=false,catId=null){
  grp.userData={mv:true,name,col,dim,builtIn,catId,
    op:grp.position.clone(),or:grp.rotation.y};
  items.push(grp);scene.add(grp);return grp;
}

/* ═══════════════════════════════════════════════════════════════
   §6  ROOM
   ═══════════════════════════════════════════════════════════════ */
function buildRoom(){
  const fl=shad(bx(RW,.04,RD,M.floor),false,true);
  fl.position.set(RW/2,-.02,RD/2);scene.add(fl);

  ceilMesh=bx(RW,.04,RD,M.ceil);
  ceilMesh.position.set(RW/2,WH+.02,RD/2);scene.add(ceilMesh);

  // ceiling lights
  const lMat=new THREE.MeshStandardMaterial({color:0xfff8ee,emissive:0xfff0d0,emissiveIntensity:.35,roughness:.4});
  [RD*.28,RD*.68].forEach(z=>{
    const b=cyl(.15,.03,M.hndl);b.position.set(RW/2,WH-.015,z);scene.add(b);
    const d=cyl(.12,.02,lMat);d.position.set(RW/2,WH-.04,z);scene.add(d);
  });

  const addWall=(w,h,d,x,y,z)=>{const m=shad(bx(w,h,d,M.wall),false,true);
    m.position.set(x,y,z);scene.add(m);wallMeshes.push(m);return m};

  addWall(RW,WH,WT, RW/2,WH/2,-WT/2);       // back
  addWall(WT,WH,RD, RW+WT/2,WH/2,RD/2);     // right
  addWall(RW,WH,WT, RW/2,WH/2,RD+WT/2);     // front

  // left wall with 2 door openings
  const dw=f(2,6),dh=f(7),d1z=f(1,6),d2z=f(10,6);
  [[0,d1z-dw/2],[d1z+dw/2,d2z-dw/2],[d2z+dw/2,RD]].forEach(([z0,z1])=>{
    const l=z1-z0;if(l<.01)return;
    addWall(WT,WH,l, -WT/2,WH/2,z0+l/2);
  });
  [d1z,d2z].forEach(cz=>{const lh=WH-dh;
    addWall(WT,lh,dw, -WT/2,dh+lh/2,cz);
  });
}

/* ═══════════════════════════════════════════════════════════════
   §7  BUILT-IN KITCHEN ITEMS (from floor plan)
   ═══════════════════════════════════════════════════════════════ */

function mkFridge(){
  const g=new THREE.Group();
  const bd=shad(bx(FR_W-.01,FR_H,FR_D,M.steel));bd.position.set(0,FR_H/2,0);g.add(bd);
  const fh=FR_H*.35;
  const fd=bx(FR_W-.02,fh-.02,.025,M.steelD);fd.position.set(0,FR_H-fh/2,FR_D/2+.013);g.add(fd);
  const rh=FR_H*.60;
  const rd=bx(FR_W-.02,rh-.02,.025,M.steelD);rd.position.set(0,rh/2+.015,FR_D/2+.013);g.add(rd);
  const hGeo=new THREE.BoxGeometry(FR_W*.55,.018,.022);
  [FR_H*.645,FR_H*.34].forEach(y=>{const h=new THREE.Mesh(hGeo,M.hndl);h.position.set(0,y,FR_D/2+.032);g.add(h)});
  const line=bx(FR_W-.02,.004,.03,M.steel);line.position.set(0,FR_H*.635,FR_D/2+.013);g.add(line);
  g.position.set(FR_W/2,0,FR_D/2);
  return reg(g,'Fridge','#c8c8d0',`2'-6"×2'×6'h`,true);
}

function mkTallUnit(){
  const g=new THREE.Group();
  const bd=shad(bx(TU_W,TU_H,TU_D,M.tunit));bd.position.set(0,TU_H/2,0);g.add(bd);
  const dw=TU_W/2-.01;
  [-1,1].forEach(s=>{
    const df=bx(dw,TU_H-.03,.015,M.cab);df.position.set(s*TU_W/4,TU_H/2,TU_D/2+.008);g.add(df);
    const ip=bx(dw-.06,TU_H-.12,.004,M.door);ip.position.set(s*TU_W/4,TU_H/2,TU_D/2+.018);g.add(ip);
    const h=cyl(.007,.12,M.hndl);h.position.set(s*(TU_W/4+dw*.38),TU_H*.5,TU_D/2+.03);g.add(h);
  });
  g.position.set(FR_W+TU_W/2,0,TU_D/2);
  return reg(g,'Tall Unit','#6a4e1e',`2'-3"×2'×7'h`,true);
}

function mkRollingShutter(){
  const g=new THREE.Group(),sH=f(8);
  const fr=bx(RS_W+.04,sH+.04,.04,M.hndl);fr.position.set(0,sH/2,.02);g.add(fr);
  const n=32,sh=sH/n;
  for(let i=0;i<n;i++){const sl=bx(RS_W-.02,sh-.002,.018,M.rshut);sl.position.set(0,sh/2+i*sh+.01,.02);g.add(sl)}
  g.position.set(FR_W+TU_W+RS_W/2,0,.02);
  return reg(g,'Rolling Shutter','#78889a',`2'-0" wide`,true);
}

function mkRightCounter(){
  const g=new THREE.Group(),L=RC_LEN;
  const tk=bx(CD-TKD,TK,L,M.tkick);tk.position.set(TKD/2,TK/2,0);g.add(tk);
  const cbH=CH-CTH-TK;
  const cb=shad(bx(CD,cbH,L,M.cab));cb.position.set(0,TK+cbH/2,0);g.add(cb);
  const nD=7,dL=L/nD;
  for(let i=0;i<nD;i++){const dz=-L/2+dL*(i+.5);
    const dp=bx(.012,cbH-.04,dL-.025,M.cab);dp.position.set(-CD/2-.006,TK+cbH/2,dz);g.add(dp);
    const ip=bx(.003,cbH-.12,dL-.08,M.door);ip.position.set(-CD/2-.013,TK+cbH/2,dz);g.add(ip);
    const h=new THREE.Mesh(new THREE.BoxGeometry(.008,.008,.08),M.hndl);h.position.set(-CD/2-.024,TK+cbH*.52,dz);g.add(h);
  }
  const ct=shad(bx(CD+.03,CTH,L+.02,M.ctr),true,true);ct.position.set(-.01,CH-CTH/2,0);g.add(ct);
  const bsH=UBY-CH;
  const bs=bx(.01,bsH,L,M.bspl);bs.position.set(CD/2-.005,CH+bsH/2,0);g.add(bs);
  g.position.set(RW-CD/2,0,RC_Z0+L/2);
  return reg(g,'Right Counter','#6e4c1e',`12'-9"×2'`,true);
}

function mkSinkCounter(){
  const g=new THREE.Group(),W=SK_W;
  const tk=bx(W,TK,CD-TKD,M.tkick);tk.position.set(0,TK/2,TKD/2);g.add(tk);
  const cbH=CH-CTH-TK;
  const cb=shad(bx(W,cbH,CD,M.cab));cb.position.set(0,TK+cbH/2,0);g.add(cb);
  const nd=3,ddw=W/nd;
  for(let i=0;i<nd;i++){const dx=-W/2+ddw*(i+.5);
    const dp=bx(ddw-.025,cbH-.04,.012,M.cab);dp.position.set(dx,TK+cbH/2,-CD/2-.006);g.add(dp);
    const ip=bx(ddw-.08,cbH-.12,.003,M.door);ip.position.set(dx,TK+cbH/2,-CD/2-.013);g.add(ip);
    const h=new THREE.Mesh(new THREE.BoxGeometry(.08,.008,.008),M.hndl);h.position.set(dx,TK+cbH*.52,-CD/2-.024);g.add(h);
  }
  const ct=shad(bx(W+.03,CTH,CD+.03,M.ctr),true,true);ct.position.set(0,CH-CTH/2,.01);g.add(ct);
  const bsH=UBY-CH;
  const bs=bx(W,bsH,.01,M.bspl);bs.position.set(0,CH+bsH/2,CD/2-.005);g.add(bs);

  // Double sink basins
  const bW=.32,bD=.28,bH=.13,gap=.05,sY=CH-.002;
  [-1,1].forEach(side=>{const cx=side*(bW/2+gap/2);
    const bot=bx(bW,.004,bD,M.sink);bot.position.set(cx,sY-bH,0);g.add(bot);
    const wL=bx(.004,bH,bD,M.sink);wL.position.set(cx-bW/2,sY-bH/2,0);g.add(wL);
    const wR=bx(.004,bH,bD,M.sink);wR.position.set(cx+bW/2,sY-bH/2,0);g.add(wR);
    const wF=bx(bW,bH,.004,M.sink);wF.position.set(cx,sY-bH/2,-bD/2);g.add(wF);
    const wB=bx(bW,bH,.004,M.sink);wB.position.set(cx,sY-bH/2,bD/2);g.add(wB);
    const rim=bx(bW+.01,.006,bD+.01,M.sink);rim.position.set(cx,sY-.001,0);g.add(rim);
    const dr=new THREE.Mesh(new THREE.CircleGeometry(.02,16),new THREE.MeshStandardMaterial({color:0x606068,metalness:.8,roughness:.18}));
    dr.rotation.x=-Math.PI/2;dr.position.set(cx,sY-bH+.005,0);g.add(dr);
  });

  // Faucet
  const fG=new THREE.Group();
  const fBase=cyl(.025,.008,M.faucet);fBase.position.set(0,.004,0);fG.add(fBase);
  const fStem=cyl(.012,.24,M.faucet);fStem.position.set(0,.128,0);fG.add(fStem);
  const curve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,.248,0),new THREE.Vector3(0,.30,0),
    new THREE.Vector3(0,.32,-.02),new THREE.Vector3(0,.33,-.06),
    new THREE.Vector3(0,.315,-.10),new THREE.Vector3(0,.27,-.13),
    new THREE.Vector3(0,.22,-.14)]);
  fG.add(new THREE.Mesh(new THREE.TubeGeometry(curve,20,.006,8,false),M.faucet));
  [-.032,.032].forEach(ox=>{
    const lev=new THREE.Group();
    lev.add(cyl(.01,.015,M.hndl));
    const arm=bx(.025,.006,.006,M.hndl);arm.position.set(.012,.01,0);lev.add(arm);
    lev.position.set(ox,.128,0);fG.add(lev);
  });
  fG.position.set(0,sY,-bD/2-.06);g.add(fG);

  g.position.set(f(0,3)+W/2,0,SK_Z0+CD/2);
  return reg(g,'Sink Counter','#6e4c1e',`4'-9"×2' + Sink`,true);
}

function mkHob(){
  const g=new THREE.Group(),hW=CD*.78,hD=.55;
  const sf=shad(bx(hW,.014,hD,M.hob));g.add(sf);
  const spots=[[-hW*.22,-hD*.22],[hW*.22,-hD*.22],[-hW*.22,hD*.22],[hW*.22,hD*.22]];
  spots.forEach(([px,pz],idx)=>{
    const bigR=idx<2?.055:.048;
    const outer=new THREE.Mesh(new THREE.TorusGeometry(bigR,.006,8,28),M.ring);
    outer.rotation.x=-Math.PI/2;outer.position.set(px,.01,pz);g.add(outer);
    const inner=new THREE.Mesh(new THREE.TorusGeometry(bigR*.5,.004,8,20),M.ring);
    inner.rotation.x=-Math.PI/2;inner.position.set(px,.01,pz);g.add(inner);
    const cap=cyl(.012,.005,M.grate);cap.position.set(px,.012,pz);g.add(cap);
    for(let a=0;a<4;a++){const bar=bx(bigR*2.2,.006,.006,M.grate);bar.position.set(px,.016,pz);bar.rotation.y=a*Math.PI/4;g.add(bar)}
  });
  for(let i=0;i<4;i++){const kx=-hW*.35+i*(hW*.7/3);
    const knob=cyl(.012,.008,M.hndl,12);knob.rotation.x=Math.PI/2;knob.position.set(kx,.005,hD/2+.01);g.add(knob);
    const dot=cyl(.003,.003,new THREE.MeshStandardMaterial({color:0xff3030,emissive:0xff0000,emissiveIntensity:.3}));
    dot.rotation.x=Math.PI/2;dot.position.set(kx,.005,hD/2+.019);g.add(dot);
  }
  g.position.set(RW-CD/2,CH+.005,RC_Z0+RC_LEN*.42);
  return reg(g,'HOB (Cooking)','#141418','4-Burner',true);
}

function mkShelf(idx,zStart,len){
  const g=new THREE.Group();
  const body=shad(bx(UD,UH,len,M.ucab));g.add(body);
  const shelf=bx(UD-.01,.01,len-.01,M.hndl);shelf.position.set(0,-UH*.3,0);g.add(shelf);
  const dLen=len/2-.01;
  [-1,1].forEach(s=>{
    const gl=bx(.004,UH-.04,dLen,M.glass);gl.position.set(-UD/2-.002,0,s*dLen/2+s*.005);g.add(gl);
    const fr=bx(.006,UH-.03,dLen+.005,M.hndl);fr.position.set(-UD/2-.003,0,s*dLen/2+s*.005);g.add(fr);
    const hn=cyl(.005,.10,M.hndl);hn.position.set(-UD/2-.015,-.02,s*dLen/2+s*.005);g.add(hn);
  });
  g.position.set(RW-UD/2,UBY+UH/2,zStart+len/2);
  return reg(g,`Kitchen Shelf ${idx}`,'#7c5c24','Wall Cabinet',true);
}

/* ═══════════════════════════════════════════════════════════════
   §8  CATALOG ITEM BUILDERS
   ═══════════════════════════════════════════════════════════════ */

function buildChimney(){
  const g=new THREE.Group();
  const canopy=shad(bx(f(2),f(0,8),f(1,4),M.steel));canopy.position.set(0,f(0,4),0);g.add(canopy);
  [-1,1].forEach(s=>{const fl=bx(f(0,10),.008,f(1,2),M.grate);fl.position.set(s*f(0,5),.005,0);g.add(fl)});
  const chimPipe=bx(f(0,10),f(2),f(0,8),M.steel);chimPipe.position.set(0,f(0,8)+f(1),0);g.add(chimPipe);
  return g;
}
function buildMicrowave(){
  const g=new THREE.Group();
  const body=shad(bx(f(1,8),f(1),f(1,2),M.steel));body.position.set(0,f(0,6),0);g.add(body);
  const door=bx(f(1,2),f(0,9),.008,M.glass);door.position.set(-.08,f(0,6),-f(0,7));g.add(door);
  const panel=bx(f(0,4),f(0,9),.008,M.black);panel.position.set(f(0,8),f(0,6),-f(0,7));g.add(panel);
  const h=cyl(.005,f(0,8),M.hndl);h.position.set(-.08,f(0,6),-f(0,7)-.012);g.add(h);
  return g;
}
function buildOven(){
  const g=new THREE.Group();
  const body=shad(bx(f(2),f(2,6),f(2),M.steel));body.position.set(0,f(1,3),0);g.add(body);
  const door=bx(f(1,10),f(1,6),.015,M.glass);door.position.set(0,f(1),f(1)+.008);g.add(door);
  const frame=bx(f(1,10)+.02,f(1,6)+.02,.008,M.hndl);frame.position.set(0,f(1),f(1)+.012);g.add(frame);
  const handle=bx(f(1,6),.02,.02,M.hndl);handle.position.set(0,f(1,10),f(1)+.02);g.add(handle);
  for(let i=0;i<4;i++){const k=cyl(.014,.01,M.hndl,12);k.rotation.x=Math.PI/2;
    k.position.set(-f(0,8)+i*f(0,5),f(2,3),f(1)+.012);g.add(k)}
  return g;
}
function buildDishwasher(){
  const g=new THREE.Group();const h=CH-TK;
  const body=shad(bx(f(2),h,f(2),M.steel));body.position.set(0,h/2+TK,0);g.add(body);
  const tk2=bx(f(1,8),TK,f(1,8),M.tkick);tk2.position.set(0,TK/2,0);g.add(tk2);
  const door=bx(f(1,10),h-.04,.015,M.steelD);door.position.set(0,h/2+TK,-f(1)-.008);g.add(door);
  const handle=bx(f(1,6),.025,.02,M.hndl);handle.position.set(0,h*.7+TK,-f(1)-.02);g.add(handle);
  return g;
}
function buildWaterPurifier(){
  const g=new THREE.Group();
  const body=shad(bx(f(1,2),f(1,6),f(0,10),M.white));body.position.set(0,f(0,9),0);g.add(body);
  const panel=bx(f(1),.04,f(0,8),M.blue);panel.position.set(0,f(1),0);g.add(panel);
  const tap=cyl(.008,.06,M.hndl);tap.position.set(0,f(0,2),-f(0,5)-.01);tap.rotation.x=Math.PI/4;g.add(tap);
  return g;
}
function buildCoffeeMaker(){
  const g=new THREE.Group();
  const body=shad(bx(f(0,8),f(1,2),f(0,8),M.black));body.position.set(0,f(0,7),0);g.add(body);
  const top=bx(f(0,8),f(0,2),f(0,8),M.plastic);top.position.set(0,f(1,3),0);g.add(top);
  const carafe=new THREE.Mesh(new THREE.CylinderGeometry(f(0,3),f(0,2.5),f(0,6),12),
    new THREE.MeshStandardMaterial({color:0x885522,roughness:.3,metalness:.1,transparent:true,opacity:.5}));
  carafe.position.set(0,f(0,3),f(0,5));g.add(carafe);
  return g;
}
function buildToaster(){
  const g=new THREE.Group();
  const body=shad(bx(f(0,10),f(0,7),f(0,6),M.steel));body.position.set(0,f(0,3.5),0);g.add(body);
  [-.04,.04].forEach(x=>{const sl=bx(.02,f(0,2),.003,M.black);sl.position.set(x,f(0,7),0);g.add(sl)});
  const lever=bx(.03,.015,.008,M.hndl);lever.position.set(f(0,6),f(0,3),0);lever.rotation.z=.3;g.add(lever);
  return g;
}
function buildMixerGrinder(){
  const g=new THREE.Group();
  const base=shad(cyl(f(0,4),.06,M.white));base.position.set(0,.03,0);g.add(base);
  const motor=shad(cyl(f(0,3),f(0,8),M.white));motor.position.set(0,f(0,4)+.03,0);g.add(motor);
  const jar=new THREE.Mesh(new THREE.CylinderGeometry(f(0,2.5),f(0,3),f(0,8),12),
    new THREE.MeshStandardMaterial({color:0xccddee,roughness:.1,metalness:.05,transparent:true,opacity:.35}));
  jar.position.set(0,f(0,8)+.06,0);g.add(jar);
  const lid=cyl(f(0,2.5),.02,M.white);lid.position.set(0,f(1,2)+.06,0);g.add(lid);
  return g;
}
function buildSmallTable(){
  const g=new THREE.Group();const tH=f(2,6),tW=f(3),tD=f(2);
  const top=shad(bx(tW,.04,tD,M.wood2));top.position.set(0,tH,0);g.add(top);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz])=>{
    const leg=bx(.04,tH-.04,.04,M.wood2);leg.position.set(sx*(tW/2-.06),tH/2-.02,sz*(tD/2-.06));g.add(leg)});
  return g;
}
function buildChair(){
  const g=new THREE.Group();const sH=f(1,6);
  const seat=bx(f(1,4),.035,f(1,4),M.wood2);seat.position.set(0,sH,0);g.add(seat);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz])=>{
    const leg=bx(.03,sH,.03,M.wood2);leg.position.set(sx*f(0,6),sH/2,sz*f(0,6));g.add(leg)});
  const back=bx(f(1,4),.6,.03,M.wood2);back.position.set(0,sH+.32,f(0,6));g.add(back);
  return g;
}
function buildStool(){
  const g=new THREE.Group();const sH=f(2,2);
  const seat=cyl(f(0,6),.035,M.wood2);seat.position.set(0,sH,0);g.add(seat);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;
    const leg=bx(.025,sH,.025,M.wood2);leg.position.set(Math.cos(a)*f(0,4),sH/2,Math.sin(a)*f(0,4));g.add(leg)}
  const ring=new THREE.Mesh(new THREE.TorusGeometry(f(0,4.5),.012,6,20),M.hndl);
  ring.rotation.x=Math.PI/2;ring.position.set(0,sH*.45,0);g.add(ring);
  return g;
}
function buildKitchenIsland(){
  const g=new THREE.Group();const iW=f(4),iD=f(2),iH=CH;
  const tk2=bx(iW-TKD*2,TK,iD-TKD*2,M.tkick);tk2.position.set(0,TK/2,0);g.add(tk2);
  const cbH2=iH-CTH-TK;
  const cab2=shad(bx(iW,cbH2,iD,M.cab));cab2.position.set(0,TK+cbH2/2,0);g.add(cab2);
  const ct2=shad(bx(iW+.03,CTH,iD+.03,M.ctr),true,true);ct2.position.set(0,iH-CTH/2,0);g.add(ct2);
  const nD2=3,dw2=iW/nD2;
  for(let i=0;i<nD2;i++){const dx=-iW/2+dw2*(i+.5);
    const dp=bx(dw2-.03,cbH2-.04,.012,M.cab);dp.position.set(dx,TK+cbH2/2,-iD/2-.006);g.add(dp);
    const h=new THREE.Mesh(new THREE.BoxGeometry(.07,.008,.008),M.hndl);h.position.set(dx,TK+cbH2*.52,-iD/2-.02);g.add(h);
  }
  return g;
}
function buildDishRack(){
  const g=new THREE.Group();const rW=f(1,6),rD=f(1),rH=f(0,10);
  const base=bx(rW,.008,rD,M.hndl);base.position.set(0,.004,0);g.add(base);
  for(let i=0;i<8;i++){const wire=cyl(.003,rH,M.hndl);wire.position.set(-rW/2+.03+i*(rW-.06)/7,rH/2+.008,0);g.add(wire)}
  [rD/2-.01,-rD/2+.01].forEach(z=>{const rail=bx(rW,.008,.008,M.hndl);rail.position.set(0,rH+.004,z);g.add(rail)});
  return g;
}
function buildSpiceRack(){
  const g=new THREE.Group();const rW=f(1,8),sh=f(0,4);
  for(let i=0;i<3;i++){
    const shelf=bx(rW,.008,f(0,6),M.wood2);shelf.position.set(0,sh*i+sh/2,0);g.add(shelf);
    const rail=bx(rW,.02,.005,M.hndl);rail.position.set(0,sh*i+sh/2+.015,-f(0,3)-.003);g.add(rail);
  }
  const back=bx(rW,sh*3,.008,M.wood2);back.position.set(0,sh*1.5,f(0,3));g.add(back);
  return g;
}
function buildExtraCabinet(){
  const g=new THREE.Group();const cW=f(2),cH=f(3),cD2=f(1,6);
  const body=shad(bx(cW,cH,cD2,M.cab));body.position.set(0,cH/2,0);g.add(body);
  const door2=bx(cW-.03,cH-.04,.012,M.cab);door2.position.set(0,cH/2,-cD2/2-.006);g.add(door2);
  const ip2=bx(cW-.1,cH-.14,.003,M.door);ip2.position.set(0,cH/2,-cD2/2-.013);g.add(ip2);
  const h2=cyl(.007,.1,M.hndl);h2.position.set(cW*.2,cH*.5,-cD2/2-.025);g.add(h2);
  return g;
}
function buildOpenShelf(){
  const g=new THREE.Group();const sW2=f(2,6),sD2=f(1),sH2=f(4);
  const sides=[-sW2/2,sW2/2];
  sides.forEach(x=>{const panel=bx(.02,sH2,sD2,M.wood2);panel.position.set(x,sH2/2,0);g.add(panel)});
  for(let i=0;i<4;i++){const shelf=bx(sW2-.02,.015,sD2,M.wood2);shelf.position.set(0,sH2/4*i+.1,0);g.add(shelf)}
  const back=bx(sW2,.015*0+sH2,.01,M.wood2);back.position.set(0,sH2/2,sD2/2-.005);g.add(back);
  return g;
}
function buildTrashCan(){
  const g=new THREE.Group();const tR=f(0,6),tH2=f(2);
  const body=shad(cyl(tR,tH2,M.plastic,20));body.position.set(0,tH2/2,0);g.add(body);
  const lid=cyl(tR+.01,.03,M.plastic,20);lid.position.set(0,tH2+.015,0);g.add(lid);
  const pedal=bx(.06,.015,.04,M.hndl);pedal.position.set(0,.01,tR+.01);g.add(pedal);
  return g;
}
function buildPlantPot(){
  const g=new THREE.Group();
  const pot=new THREE.Mesh(new THREE.CylinderGeometry(f(0,5),f(0,4),f(0,10),16),M.terra);
  pot.position.set(0,f(0,5),0);g.add(pot);
  const soil=cyl(f(0,4.8),.02,new THREE.MeshStandardMaterial({color:0x3a2510,roughness:.9}));
  soil.position.set(0,f(0,10),0);g.add(soil);
  const foliage=new THREE.Mesh(new THREE.SphereGeometry(f(0,7),12,10),M.green);
  foliage.position.set(0,f(0,10)+f(0,6),0);g.add(foliage);
  return g;
}
function buildFruitBowl(){
  const g=new THREE.Group();
  const bowl=new THREE.Mesh(new THREE.SphereGeometry(.14,16,10,0,Math.PI*2,0,Math.PI*.45),M.wood2);
  bowl.rotation.x=Math.PI;bowl.position.set(0,.12,0);g.add(bowl);
  const base=cyl(.06,.015,M.wood2);base.position.set(0,.008,0);g.add(base);
  // fruits
  const fMat=[M.red,M.green,new THREE.MeshStandardMaterial({color:0xffaa00,roughness:.5})];
  [[-.04,.15,-.02],[.04,.16,.03],[0,.17,-.01],[-.03,.15,.04],[.05,.15,0]].forEach(([x,y,z],i)=>{
    const fruit=new THREE.Mesh(new THREE.SphereGeometry(.025,8,8),fMat[i%3]);
    fruit.position.set(x,y,z);g.add(fruit);
  });
  return g;
}
function buildPaperTowel(){
  const g=new THREE.Group();
  const base=cyl(.06,.015,M.hndl);base.position.set(0,.008,0);g.add(base);
  const rod=cyl(.008,f(1,2),M.hndl);rod.position.set(0,f(0,7)+.008,0);g.add(rod);
  const roll=cyl(.04,f(0,8),M.white,16);roll.position.set(0,f(0,6),0);g.add(roll);
  return g;
}
function buildKnifeBlock(){
  const g=new THREE.Group();
  const body=shad(bx(f(0,8),f(0,10),f(0,4),M.wood2));body.position.set(0,f(0,5),0);g.add(body);
  for(let i=0;i<5;i++){const blade=bx(.002,f(0,4),.005,M.hndl);
    blade.position.set(-f(0,3)+i*f(0,1.5),f(0,10)+f(0,2),0);g.add(blade)}
  return g;
}

/* ═══════════════════════════════════════════════════════════════
   §9  CATALOG DEFINITION
   ═══════════════════════════════════════════════════════════════ */
const CATALOG=[
  // Appliances
  {cat:'appliances',id:'chimney',name:'Chimney Hood',em:'🌬️',col:'#c0c0c8',dim:'2\'×1\'6"',baseY:CH+f(0,6),build:buildChimney},
  {cat:'appliances',id:'microwave',name:'Microwave',em:'📡',col:'#c8c8d0',dim:'1\'8"×1\'2"',baseY:CH,build:buildMicrowave},
  {cat:'appliances',id:'oven',name:'Oven / OTG',em:'🔥',col:'#c8c8d0',dim:'2\'×2\'×2\'6"',baseY:0,build:buildOven},
  {cat:'appliances',id:'dishwasher',name:'Dishwasher',em:'🫧',col:'#c8c8d0',dim:'2\'×2\'',baseY:0,build:buildDishwasher},
  {cat:'appliances',id:'purifier',name:'Water Purifier',em:'💧',col:'#f0f0f0',dim:'1\'2"×10"',baseY:CH,build:buildWaterPurifier},
  {cat:'appliances',id:'coffee',name:'Coffee Maker',em:'☕',col:'#1a1a20',dim:'8"×8"',baseY:CH,build:buildCoffeeMaker},
  {cat:'appliances',id:'toaster',name:'Toaster',em:'🍞',col:'#c8c8d0',dim:'10"×6"',baseY:CH,build:buildToaster},
  {cat:'appliances',id:'mixer',name:'Mixer Grinder',em:'🥤',col:'#f0f0f0',dim:'8"×8"',baseY:CH,build:buildMixerGrinder},
  // Furniture
  {cat:'furniture',id:'table',name:'Dining Table',em:'🪑',col:'#8b6832',dim:'3\'×2\'',baseY:0,build:buildSmallTable},
  {cat:'furniture',id:'chair',name:'Chair',em:'💺',col:'#8b6832',dim:'1\'4"×1\'4"',baseY:0,build:buildChair},
  {cat:'furniture',id:'stool',name:'Bar Stool',em:'🪑',col:'#8b6832',dim:'1\' dia',baseY:0,build:buildStool},
  {cat:'furniture',id:'island',name:'Kitchen Island',em:'🏝️',col:'#6e4c1e',dim:'4\'×2\'',baseY:0,build:buildKitchenIsland},
  // Storage
  {cat:'storage',id:'dishrack',name:'Dish Rack',em:'🍽️',col:'#e0e0e8',dim:'1\'6"×1\'',baseY:CH,build:buildDishRack},
  {cat:'storage',id:'spicerack',name:'Spice Rack',em:'🧂',col:'#8b6832',dim:'1\'8" wide',baseY:CH,build:buildSpiceRack},
  {cat:'storage',id:'cabinet',name:'Extra Cabinet',em:'🗄️',col:'#6e4c1e',dim:'2\'×1\'6"×3\'h',baseY:0,build:buildExtraCabinet},
  {cat:'storage',id:'openshelf',name:'Open Shelf',em:'📚',col:'#8b6832',dim:'2\'6"×1\'×4\'h',baseY:0,build:buildOpenShelf},
  // Décor
  {cat:'decor',id:'trash',name:'Trash Can',em:'🗑️',col:'#444450',dim:'1\' dia',baseY:0,build:buildTrashCan},
  {cat:'decor',id:'plant',name:'Plant Pot',em:'🌿',col:'#c06030',dim:'10" dia',baseY:0,build:buildPlantPot},
  {cat:'decor',id:'fruit',name:'Fruit Bowl',em:'🍎',col:'#8b6832',dim:'11" dia',baseY:CH,build:buildFruitBowl},
  {cat:'decor',id:'towel',name:'Paper Towel',em:'🧻',col:'#e0e0e8',dim:'5" dia',baseY:CH,build:buildPaperTowel},
  {cat:'decor',id:'knives',name:'Knife Block',em:'🔪',col:'#8b6832',dim:'8"×4"',baseY:CH,build:buildKnifeBlock},
];
CATALOG.forEach(c=>CAT_LOOKUP[c.id]=c);

/* ═══════════════════════════════════════════════════════════════
   §10  GRID
   ═══════════════════════════════════════════════════════════════ */
function buildGrid(){
  const g=new THREE.Group();
  const mat=new THREE.LineBasicMaterial({color:0x445566,transparent:true,opacity:.3});
  for(let x=0;x<=RW+.01;x+=GSNAP){
    const pts=[new THREE.Vector3(x,.004,0),new THREE.Vector3(x,.004,RD)];
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),mat));
  }
  for(let z=0;z<=RD+.01;z+=GSNAP){
    const pts=[new THREE.Vector3(0,.004,z),new THREE.Vector3(RW,.004,z)];
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),mat));
  }
  // Room outline
  const oMat=new THREE.LineBasicMaterial({color:0x6c63ff,transparent:true,opacity:.6});
  const ol=[new THREE.Vector3(0,.005,0),new THREE.Vector3(RW,.005,0),
    new THREE.Vector3(RW,.005,RD),new THREE.Vector3(0,.005,RD),new THREE.Vector3(0,.005,0)];
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ol),oMat));
  g.visible=false; // hidden in walk mode
  return g;
}

/* ═══════════════════════════════════════════════════════════════
   §11  LIGHTING
   ═══════════════════════════════════════════════════════════════ */
function buildLights(){
  scene.add(new THREE.AmbientLight(0xfff5e6,.42));
  scene.add(new THREE.HemisphereLight(0xb5d4ff,0x806040,.2));
  const sun=new THREE.DirectionalLight(0xfff8f0,1.0);
  sun.position.set(-3,WH*1.5,RD*.25);sun.castShadow=true;
  const sc=sun.shadow.camera;sun.shadow.mapSize.set(2048,2048);
  sc.near=.1;sc.far=16;sc.left=-5;sc.right=5;sc.top=7;sc.bottom=-2;
  sun.shadow.bias=-.0006;scene.add(sun);
  const fill=new THREE.DirectionalLight(0xe5edff,.3);
  fill.position.set(RW+2,WH,RD*.7);scene.add(fill);
  [[RW/2,WH-.06,RD*.28,.65],[RW/2,WH-.06,RD*.68,.5]].forEach(([x,y,z,i])=>{
    const p=new THREE.PointLight(0xfff0d0,i,RD*1.5);p.position.set(x,y,z);
    p.castShadow=true;p.shadow.mapSize.set(512,512);scene.add(p);
  });
  [RC_Z0+RC_LEN*.3,RC_Z0+RC_LEN*.7].forEach(z=>{
    const uc=new THREE.PointLight(0xffffff,.22,1.8);
    uc.position.set(RW-CD*.5,UBY-.02,z);scene.add(uc);
  });
}

/* ═══════════════════════════════════════════════════════════════
   §12  WALK MODE
   ═══════════════════════════════════════════════════════════════ */
function tickWalk(dt){
  if(!fpCtrl.isLocked)return;
  const spd=SPD*dt;
  const fwd=new THREE.Vector3();camera.getWorldDirection(fwd);fwd.y=0;fwd.normalize();
  const rt=new THREE.Vector3(fwd.z,0,-fwd.x);
  const mv=new THREE.Vector3();
  if(keys.KeyW||keys.ArrowUp)mv.add(fwd);
  if(keys.KeyS||keys.ArrowDown)mv.sub(fwd);
  if(keys.KeyD||keys.ArrowRight)mv.add(rt);
  if(keys.KeyA||keys.ArrowLeft)mv.sub(rt);
  if(mv.lengthSq()>0){mv.normalize().multiplyScalar(spd);camera.position.add(mv)}
  const p=camera.position;
  p.x=Math.max(PR,Math.min(RW-PR,p.x));
  p.z=Math.max(PR,Math.min(RD-PR,p.z));
  items.forEach(it=>{
    const bb=new THREE.Box3().setFromObject(it);if(bb.max.y<.3)return;
    bb.expandByScalar(-.015);
    if(!bb.containsPoint(new THREE.Vector3(p.x,bb.min.y+.05,p.z)))return;
    const cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
    const dx=p.x-cx,dz=p.z-cz;
    const hw=(bb.max.x-bb.min.x)/2,hd=(bb.max.z-bb.min.z)/2;
    const ox=hw-Math.abs(dx),oz=hd-Math.abs(dz);
    if(ox<oz)p.x+=Math.sign(dx)*(ox+.02);else p.z+=Math.sign(dz)*(oz+.02);
  });
  p.y=EYE;
}

/* ═══════════════════════════════════════════════════════════════
   §13  DESIGN MODE — drag, placement, delete
   ═══════════════════════════════════════════════════════════════ */
function onPtrMove(e){
  if(mode!=='design')return;
  mpt.x=(e.clientX/innerWidth)*2-1;
  mpt.y=-(e.clientY/innerHeight)*2+1;

  // Ghost placement
  if(placing&&ghost){
    ray.setFromCamera(mpt,camera);
    const pt=new THREE.Vector3();
    if(ray.ray.intersectPlane(gndPlane,pt)){
      ghost.position.x=gridOn?Math.round(pt.x/GSNAP)*GSNAP:pt.x;
      ghost.position.z=gridOn?Math.round(pt.z/GSNAP)*GSNAP:pt.z;
    }
    return;
  }

  // Dragging
  if(dragging&&selected){
    ray.setFromCamera(mpt,camera);
    const pt=new THREE.Vector3();
    if(!ray.ray.intersectPlane(gndPlane,pt))return;
    let nx=pt.x+dragOff.x, nz=pt.z+dragOff.z;
    if(gridOn){nx=Math.round(nx/GSNAP)*GSNAP;nz=Math.round(nz/GSNAP)*GSNAP}
    selected.position.x=nx;selected.position.z=nz;
    clampToRoom(selected);
    emAll(selected,overlap(selected)?0x3a0000:0x001a00);
    return;
  }

  // Hover
  ray.setFromCamera(mpt,camera);
  const hits=ray.intersectObjects(items,true);
  const top=hits.length?findRoot(hits[0].object):null;
  if(top!==hovered){
    if(hovered&&hovered!==selected)emAll(hovered,0);
    hovered=top;
    if(hovered&&hovered!==selected)emAll(hovered,0x1a1a00);
    renderer.domElement.style.cursor=hovered?'pointer':'';
  }
}

function onPtrDown(e){
  if(mode!=='design'||e.button!==0)return;

  // Placement confirm
  if(placing&&ghost){
    confirmPlace();return;
  }

  ray.setFromCamera(mpt,camera);
  const hits=ray.intersectObjects(items,true);
  const top=hits.length?findRoot(hits[0].object):null;
  if(top){
    sel(top);dragging=true;orbCtrl.enabled=false;
    const pt=new THREE.Vector3();
    ray.ray.intersectPlane(gndPlane,pt);
    if(pt)dragOff.set(top.position.x-pt.x,0,top.position.z-pt.z);
    renderer.domElement.style.cursor='grabbing';
  }else{desel()}
}

function onPtrUp(){
  if(!dragging)return;dragging=false;orbCtrl.enabled=true;
  if(selected){
    if(overlap(selected)){
      selected.position.copy(selected.userData.op);
      selected.rotation.y=selected.userData.or;
      toast('⚠ Overlap — snapped back');
    }
    emAll(selected,0x0a0a22);
  }
  renderer.domElement.style.cursor=hovered?'pointer':'';
}

// Placement
function startPlace(cat){
  if(placing)cancelPlace();
  placing=true;placeCat=cat;
  ghost=cat.build();
  ghost.position.set(RW/2,cat.baseY||0,RD/2);
  ghost.traverse(ch=>{if(ch.isMesh){ch.material=ch.material.clone();ch.material.transparent=true;ch.material.opacity=.4;
    if(ch.material.emissive)ch.material.emissive.setHex(0x003322)}});
  scene.add(ghost);
  $('place-hint').classList.remove('off');
  toast(`📍 Click to place ${cat.name}`);
}
function confirmPlace(){
  if(!placing||!ghost)return;
  const it=placeCat.build();
  it.position.copy(ghost.position);it.rotation.y=ghost.rotation.y;
  reg(it,placeCat.name,placeCat.col,placeCat.dim,false,placeCat.id);
  scene.remove(ghost);ghost=null;placing=false;
  $('place-hint').classList.add('off');
  rebuildItemList();sel(it);
  toast(`✅ ${placeCat.name} placed!`);placeCat=null;
}
function cancelPlace(){
  if(ghost)scene.remove(ghost);ghost=null;placing=false;placeCat=null;
  $('place-hint').classList.add('off');
}

// Delete
function deleteItem(it){
  if(!it)return;
  if(it.userData.builtIn){toast('⚠ Built-in items can\'t be deleted');return}
  const nm=it.userData.name;scene.remove(it);
  const idx=items.indexOf(it);if(idx>=0)items.splice(idx,1);
  if(selected===it)desel();rebuildItemList();
  toast(`🗑 ${nm} removed`);
}

function findRoot(o){let c=o;while(c){if(c.userData&&c.userData.mv)return c;c=c.parent}return null}
function clampToRoom(it){
  const bb=new THREE.Box3().setFromObject(it);
  if(bb.min.x<-.05)it.position.x+=(-.05-bb.min.x);
  if(bb.max.x>RW+.05)it.position.x-=(bb.max.x-RW-.05);
  if(bb.min.z<-.05)it.position.z+=(-.05-bb.min.z);
  if(bb.max.z>RD+.05)it.position.z-=(bb.max.z-RD-.05);
}
function overlap(it){
  const a=new THREE.Box3().setFromObject(it).expandByScalar(-.025);
  for(const o of items){if(o===it)continue;
    const b=new THREE.Box3().setFromObject(o).expandByScalar(-.025);
    if(a.intersectsBox(b))return true}
  return false;
}
function emAll(g,hex){g.traverse(ch=>{if(ch.isMesh&&ch.material&&ch.material.emissive)ch.material.emissive.setHex(hex)})}

/* ═══════════════════════════════════════════════════════════════
   §14  SELECTION
   ═══════════════════════════════════════════════════════════════ */
function sel(it){
  if(selected&&selected!==it)emAll(selected,0);
  selected=it;emAll(it,0x0a0a22);
  $('sel-box').classList.remove('off');
  $('sel-name').textContent=it.userData.name;
  $('sel-dims').textContent=it.userData.dim;
  document.querySelectorAll('.irow').forEach(r=>r.classList.toggle('sel',items[+r.dataset.idx]===it));
}
function desel(){
  if(selected)emAll(selected,0);selected=null;
  $('sel-box').classList.add('off');
  document.querySelectorAll('.irow').forEach(r=>r.classList.remove('sel'));
}
function rotSel(ang){
  if(!selected)return;
  selected.rotation.y+=ang;clampToRoom(selected);
  if(overlap(selected)){selected.rotation.y-=ang;toast('⚠ Can\'t rotate — overlap');return}
  toast(`↻ Rotated ${selected.userData.name}`);
}

/* ═══════════════════════════════════════════════════════════════
   §15  SAVE / LOAD
   ═══════════════════════════════════════════════════════════════ */
function saveLayout(){
  const data=items.map(it=>({
    name:it.userData.name,catId:it.userData.catId,builtIn:it.userData.builtIn,
    x:it.position.x,y:it.position.y,z:it.position.z,ry:it.rotation.y
  }));
  localStorage.setItem('kitchen3d_layout',JSON.stringify(data));
  toast('💾 Layout saved!');
}
function loadLayout(){
  const raw=localStorage.getItem('kitchen3d_layout');
  if(!raw){toast('⚠ No saved layout found');return}
  try{
    const data=JSON.parse(raw);
    // Remove added items
    items.filter(it=>!it.userData.builtIn).forEach(it=>scene.remove(it));
    const builtIns=items.filter(it=>it.userData.builtIn);
    items.length=0;items.push(...builtIns);
    // Restore built-in positions
    data.filter(d=>d.builtIn).forEach(d=>{
      const it=builtIns.find(b=>b.userData.name===d.name);
      if(it){it.position.set(d.x,d.y,d.z);it.rotation.y=d.ry}
    });
    // Recreate catalog items
    data.filter(d=>!d.builtIn&&d.catId).forEach(d=>{
      const cat=CAT_LOOKUP[d.catId];if(!cat)return;
      const it=cat.build();it.position.set(d.x,d.y,d.z);it.rotation.y=d.ry;
      reg(it,cat.name,cat.col,cat.dim,false,cat.id);
    });
    desel();rebuildItemList();toast('📂 Layout loaded!');
  }catch(e){toast('⚠ Error loading layout')}
}

/* ═══════════════════════════════════════════════════════════════
   §16  MODE SWITCH + VIEW TOGGLE
   ═══════════════════════════════════════════════════════════════ */
function setDesignVisuals(on){
  ceilMesh.visible=!on;
  wallMeshes.forEach(w=>{w.material=on?M.wallGhost:M.wall});
  if(gridGroup)gridGroup.visible=on&&gridOn;
}

function setMode(m){
  if(m===mode)return;mode=m;
  if(m==='walk'){
    orbCtrl.enabled=false;desel();cancelPlace();setDesignVisuals(false);
    camera.position.set(RW*.4,EYE,RD*.6);camera.lookAt(RW/2,EYE,0);
    $('walk-gate').style.display='';
    $('walk-hud').classList.add('off');
    $('design-ui').classList.add('off');
    toast('🚶 Walk Mode — click to enter');
  }else{
    if(fpCtrl.isLocked)fpCtrl.unlock();
    setDesignVisuals(true);
    $('walk-gate').style.display='none';
    $('walk-hud').classList.add('off');
    $('design-ui').classList.remove('off');
    if(viewIs3D)set3DView();else setTopView();
    setTimeout(()=>{orbCtrl.enabled=true;orbCtrl.update()},450);
    toast('✏️ Design Mode — drag to rearrange, add new items');
  }
  document.querySelectorAll('.mode-btn').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
}

function setTopView(){
  viewIs3D=false;
  const h=Math.max(RW,RD)*1.15;
  smoothCam(new THREE.Vector3(RW/2,h,RD/2+.01),new THREE.Vector3(RW/2,0,RD/2));
  orbCtrl.maxPolarAngle=.2;orbCtrl.minPolarAngle=0;
  $('btn-top').classList.add('active');$('btn-3d').classList.remove('active');
}
function set3DView(){
  viewIs3D=true;
  smoothCam(new THREE.Vector3(RW/2,4.5,RD/2+4),new THREE.Vector3(RW/2,0,RD/2));
  orbCtrl.maxPolarAngle=Math.PI*.48;orbCtrl.minPolarAngle=Math.PI*.05;
  $('btn-3d').classList.add('active');$('btn-top').classList.remove('active');
}

function smoothCam(pos,look){
  const sp=camera.position.clone(),sl=orbCtrl.target.clone();
  const t0=performance.now(),dur=550;
  (function tick(now){
    const t=Math.min((now-t0)/dur,1),e=t<.5?4*t*t*t:1-(-2*t+2)**3/2;
    camera.position.lerpVectors(sp,pos,e);
    orbCtrl.target.lerpVectors(sl,look,e);
    camera.lookAt(orbCtrl.target);
    if(t<1)requestAnimationFrame(tick);
  })(performance.now());
}

/* ═══════════════════════════════════════════════════════════════
   §17  UI WIRING
   ═══════════════════════════════════════════════════════════════ */
function wireUI(){
  // Walk gate
  $('walk-gate').addEventListener('click',()=>{if(mode==='walk')fpCtrl.lock()});
  fpCtrl.addEventListener('lock',()=>{$('walk-gate').style.display='none';$('walk-hud').classList.remove('off')});
  fpCtrl.addEventListener('unlock',()=>{if(mode==='walk'){$('walk-gate').style.display='';$('walk-hud').classList.add('off')}});

  // Mode buttons
  document.querySelectorAll('.mode-btn').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));

  // Info
  $('btn-info').addEventListener('click',()=>$('info-panel').classList.toggle('off'));
  $('btn-close-info').addEventListener('click',()=>$('info-panel').classList.add('off'));

  // Selection controls
  $('btn-ccw').addEventListener('click',()=>rotSel(-Math.PI/2));
  $('btn-cw').addEventListener('click',()=>rotSel(Math.PI/2));
  $('btn-del').addEventListener('click',()=>deleteItem(selected));
  $('btn-sel-reset').addEventListener('click',()=>{
    if(!selected)return;selected.position.copy(selected.userData.op);selected.rotation.y=selected.userData.or;
    toast(`↩ Reset ${selected.userData.name}`);
  });
  $('btn-reset-all').addEventListener('click',()=>{
    items.filter(it=>!it.userData.builtIn).forEach(it=>scene.remove(it));
    const bi=items.filter(it=>it.userData.builtIn);
    items.length=0;items.push(...bi);
    bi.forEach(it=>{it.position.copy(it.userData.op);it.rotation.y=it.userData.or});
    desel();rebuildItemList();toast('↩ Everything reset');
  });

  // Save/Load
  $('btn-save').addEventListener('click',saveLayout);
  $('btn-load').addEventListener('click',loadLayout);

  // Tabs
  document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{
    document.querySelectorAll('.tab').forEach(tt=>tt.classList.remove('active'));
    t.classList.add('active');
    const tab=t.dataset.tab;
    $('placed-tab').classList.toggle('off',tab!=='placed');
    $('add-tab').classList.toggle('off',tab!=='add');
    if(tab==='add')showCatalog(activeCategory);
  }));

  // Category buttons
  document.querySelectorAll('.cat-btn').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('.cat-btn').forEach(bb=>bb.classList.remove('active'));
    b.classList.add('active');showCatalog(b.dataset.cat);
  }));

  // View buttons
  $('btn-top').addEventListener('click',()=>{if(mode==='design')setTopView()});
  $('btn-3d').addEventListener('click',()=>{if(mode==='design')set3DView()});
  $('btn-grid').addEventListener('click',()=>{
    gridOn=!gridOn;$('btn-grid').classList.toggle('active',gridOn);
    if(gridGroup)gridGroup.visible=gridOn&&mode==='design';
  });

  // Keyboard
  document.addEventListener('keydown',e=>{
    keys[e.code]=true;
    if(mode==='walk'&&e.code==='KeyE')setMode('design');
    if(mode==='design'){
      if(e.code==='KeyR'){
        if(placing&&ghost)ghost.rotation.y+=Math.PI/2;
        else if(selected)rotSel(Math.PI/2);
      }
      if(e.code==='Delete'||e.code==='Backspace')deleteItem(selected);
      if(e.code==='Escape'){if(placing)cancelPlace();else desel()}
    }
  });
  document.addEventListener('keyup',e=>keys[e.code]=false);

  // Canvas mouse
  const cv=renderer.domElement;
  cv.addEventListener('pointermove',onPtrMove);
  cv.addEventListener('pointerdown',onPtrDown);
  cv.addEventListener('pointerup',onPtrUp);
  cv.addEventListener('contextmenu',e=>{e.preventDefault();if(placing)cancelPlace()});

  // Build initial UI
  rebuildItemList();
  showCatalog('appliances');
}

function rebuildItemList(){
  const list=$('item-list');list.innerHTML='';
  items.forEach((it,i)=>{
    const r=document.createElement('div');r.className='irow'+(it===selected?' sel':'');r.dataset.idx=i;
    const tag=it.userData.builtIn?'':'<span style="color:var(--teal);font-size:.6rem;margin-left:2px">NEW</span>';
    r.innerHTML=`<div style="width:10px;height:10px;border-radius:3px;flex-shrink:0;background:${it.userData.col}"></div><span class="irow-name">${it.userData.name}</span>${tag}<span class="irow-sub">${it.userData.dim}</span>`;
    r.addEventListener('click',()=>{if(mode==='design'){sel(it);orbCtrl.target.lerp(new THREE.Vector3(it.position.x,0,it.position.z),.4)}});
    list.appendChild(r);
  });
}

function showCatalog(category){
  activeCategory=category;
  const grid=$('cat-grid');grid.innerHTML='';
  CATALOG.filter(c=>c.cat===category).forEach(c=>{
    const card=document.createElement('div');card.className='cat-card';
    card.innerHTML=`<div class="cat-em">${c.em}</div><div class="cat-name">${c.name}</div><div style="font-size:.6rem;color:var(--text-dim);margin-top:2px">${c.dim}</div>`;
    card.addEventListener('click',()=>startPlace(c));
    grid.appendChild(card);
  });
}

/* ── Toast ── */
let tt=0;
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');
  clearTimeout(tt);tt=setTimeout(()=>el.classList.remove('show'),2500)}

/* ═══════════════════════════════════════════════════════════════
   §18  INIT & LOOP
   ═══════════════════════════════════════════════════════════════ */
function init(){
  clock=new THREE.Clock();
  scene=new THREE.Scene();
  scene.background=new THREE.Color(0x06060c);
  scene.fog=new THREE.FogExp2(0x06060c,.05);

  camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.04,80);
  camera.position.set(RW*.4,EYE,RD*.6);

  renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true});
  renderer.setSize(innerWidth,innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.0;
  renderer.outputColorSpace=THREE.SRGBColorSpace;

  initMats();

  fpCtrl=new PointerLockControls(camera,$('c'));
  orbCtrl=new OrbitControls(camera,$('c'));
  orbCtrl.target.set(RW/2,0,RD/2);
  orbCtrl.enableDamping=true;orbCtrl.dampingFactor=.07;
  orbCtrl.minDistance=1;orbCtrl.maxDistance=14;
  orbCtrl.maxPolarAngle=Math.PI*.48;orbCtrl.minPolarAngle=0;
  orbCtrl.enabled=false;

  buildRoom();
  mkFridge();mkTallUnit();mkRollingShutter();
  mkRightCounter();mkSinkCounter();mkHob();
  mkShelf(1,RC_Z0+RC_LEN*.04,RC_LEN*.28);
  mkShelf(2,RC_Z0+RC_LEN*.58,RC_LEN*.32);
  buildLights();

  gridGroup=buildGrid();scene.add(gridGroup);

  const gnd=new THREE.Mesh(new THREE.PlaneGeometry(50,50),
    new THREE.MeshStandardMaterial({color:0x0a0a10,roughness:1}));
  gnd.rotation.x=-Math.PI/2;gnd.position.y=-.03;gnd.receiveShadow=true;scene.add(gnd);

  wireUI();

  window.addEventListener('resize',()=>{
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
  });

  setTimeout(()=>$('loading').classList.add('done'),600);
  renderer.setAnimationLoop(loop);
}

function loop(){
  const dt=Math.min(clock.getDelta(),.05);
  if(mode==='walk')tickWalk(dt);
  if(mode==='design')orbCtrl.update();
  renderer.render(scene,camera);
}

init();
