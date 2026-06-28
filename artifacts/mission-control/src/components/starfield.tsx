import { useEffect, useRef, useState, useCallback } from 'react';

// ═══════════════════════════════════════════════════════════════════════════
//  QUATERNION MATH  — gimbal-lock-free camera orientation
// ═══════════════════════════════════════════════════════════════════════════
interface Q { x:number; y:number; z:number; w:number }
const qId   = ():Q => ({x:0,y:0,z:0,w:1});
const qNorm = (q:Q):Q => { const l=Math.hypot(q.x,q.y,q.z,q.w)||1; return {x:q.x/l,y:q.y/l,z:q.z/l,w:q.w/l}; };
const qMul  = (a:Q,b:Q):Q => ({
  x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y, y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,
  z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w, w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z,
});
const qAA = (ax:number,ay:number,az:number,ang:number):Q => { const s=Math.sin(ang/2); return {x:ax*s,y:ay*s,z:az*s,w:Math.cos(ang/2)}; };
const qSlerp = (a:Q,b:Q,t:number):Q => {
  let {x:bx,y:by,z:bz,w:bw}=b;
  let dot=a.x*bx+a.y*by+a.z*bz+a.w*bw;
  if(dot<0){bx=-bx;by=-by;bz=-bz;bw=-bw;dot=-dot;}
  if(dot>.9995) return qNorm({x:a.x+(bx-a.x)*t,y:a.y+(by-a.y)*t,z:a.z+(bz-a.z)*t,w:a.w+(bw-a.w)*t});
  const th0=Math.acos(dot),th=th0*t,s0=Math.cos(th)-dot*Math.sin(th)/Math.sin(th0),s1=Math.sin(th)/Math.sin(th0);
  return {x:s0*a.x+s1*bx,y:s0*a.y+s1*by,z:s0*a.z+s1*bz,w:s0*a.w+s1*bw};
};
const qRotV = (q:Q,v:[number,number,number]):[number,number,number] => {
  const {x,y,z,w}=q,[vx,vy,vz]=v;
  const tx=2*(y*vz-z*vy),ty=2*(z*vx-x*vz),tz=2*(x*vy-y*vx);
  return [vx+w*tx+y*tz-z*ty,vy+w*ty+z*tx-x*tz,vz+w*tz+x*ty-y*tx];
};
const qFromDO = (a:number,b:number,g:number):Q => {
  const D=Math.PI/180;
  // alpha is compass heading (world-Z rotation); negate so turning left = camera yaws left.
  // Order matches W3C spec: Rz(alpha) * Rx(beta) * Ry(gamma) — extrinsic world frame.
  return qNorm(qMul(qAA(0,0,1,-a*D),qMul(qAA(1,0,0,b*D),qAA(0,1,0,g*D))));
};

// ═══════════════════════════════════════════════════════════════════════════
//  CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════
const STAR_MAX   = 5500;
const Z_FAR      = 2500;   // max spawn depth ahead
const BOX_XY     = 5000;   // ±x,y distribution for 360° coverage
const FOV_BASE   = 430;
const SPD_CRUISE = 1.8;
const SPD_WARP   = 180;
const NEAR_CLIP  = 6;

// ═══════════════════════════════════════════════════════════════════════════
//  TYPES
// ═══════════════════════════════════════════════════════════════════════════
interface Star { x:number;y:number;z:number; size:number;bright:number; r:number;g:number;b:number; twOff:number;twSpd:number; px:number;py:number;first:boolean }
interface Nebula { dx:number;dy:number;dz:number; cr:number;cg:number;cb:number; alpha:number; angR:number }
interface Comet { active:boolean; x:number;y:number;z:number; vx:number;vy:number;vz:number; life:number;maxLife:number; spx:number;spy:number;spActive:boolean }

// ═══════════════════════════════════════════════════════════════════════════
//  STAR COLOR BY TEMPERATURE  (simplified Planckian)
// ═══════════════════════════════════════════════════════════════════════════
function starColor(temp:number):[number,number,number]{
  if(temp<3200) return [255,130,60];
  if(temp<4200) return [255,190,110];
  if(temp<5500) return [255,235,180];
  if(temp<7000) return [255,255,252];
  if(temp<9500) return [210,225,255];
  return [160,185,255];
}
function randTemp():number{
  const r=Math.random();
  if(r<0.05) return 9000+Math.random()*8000;   // blue  5%
  if(r<0.18) return 6500+Math.random()*2500;   // white 13%
  if(r<0.55) return 4800+Math.random()*1700;   // yellow 37%
  if(r<0.80) return 3500+Math.random()*1300;   // orange 25%
  return 2500+Math.random()*1000;              // red   20%
}

// ═══════════════════════════════════════════════════════════════════════════
//  NEBULA DEFINITIONS  (fixed sky-sphere positions, 10 clouds)
// ═══════════════════════════════════════════════════════════════════════════
function mkNeb(dx:number,dy:number,dz:number,cr:number,cg:number,cb:number,alpha:number,angR:number):Nebula{
  const l=Math.hypot(dx,dy,dz)||1;
  return {dx:dx/l,dy:dy/l,dz:dz/l,cr,cg,cb,alpha,angR};
}
const NEBULAS:Nebula[] = [
  mkNeb( 0.30, 0.40, 0.87,  70,120,255, 0.045, 1.8),  // front-up  blue
  mkNeb(-0.70, 0.20, 0.68, 140, 70,255, 0.038, 1.6),  // left      purple
  mkNeb( 0.85,-0.10, 0.52,  50,180,210, 0.032, 2.0),  // right     teal
  mkNeb(-0.30,-0.60, 0.74,  90, 60,220, 0.030, 1.5),  // down-front purple
  mkNeb( 0.55, 0.75, 0.35,  50,150,255, 0.028, 2.2),  // up-right  blue
  mkNeb(-0.92, 0.28, 0.28, 110, 50,200, 0.033, 1.7),  // hard-left purple
  mkNeb( 0.10,-0.85, 0.52,  70, 95,245, 0.025, 1.9),  // down      blue
  mkNeb(-0.45, 0.65, 0.61,  50,200,175, 0.022, 2.4),  // up-left   teal
  mkNeb( 0.20, 0.10,-0.98, 120, 60,180, 0.028, 1.5),  // behind    purple
  mkNeb(-0.15,-0.30,-0.94,  80,130,255, 0.020, 2.0),  // behind-dn blue
];

// ═══════════════════════════════════════════════════════════════════════════
//  WEB AUDIO  — synthesized ambient space drone
// ═══════════════════════════════════════════════════════════════════════════
interface AudioSys { ctx:AudioContext; setWarp:(w:number)=>void; destroy:()=>void }
function buildAudio():AudioSys|null {
  try {
    const ctx=new AudioContext();
    const master=ctx.createGain(); master.gain.value=0.0; master.connect(ctx.destination);
    // Drone: four detuned sine oscillators
    const FREQS=[38,56,80,115];
    const nodes=FREQS.map(f=>{
      const osc=ctx.createOscillator(); const g=ctx.createGain(); const flt=ctx.createBiquadFilter();
      osc.type='sine'; osc.frequency.value=f;
      flt.type='lowpass'; flt.frequency.value=300;
      g.gain.value=0.28;
      osc.connect(flt); flt.connect(g); g.connect(master); osc.start();
      return {osc,g};
    });
    // Fade-in master
    master.gain.setTargetAtTime(0.06,ctx.currentTime,1.5);
    return {
      ctx,
      setWarp(w:number){
        nodes.forEach(({osc,g},i)=>{
          const base=FREQS[i];
          osc.frequency.setTargetAtTime(base*(1+w*0.6),ctx.currentTime,0.2);
          g.gain.setTargetAtTime(0.28*(1+w*0.4),ctx.currentTime,0.2);
        });
        master.gain.setTargetAtTime(0.06*(1+w*0.35),ctx.currentTime,0.15);
      },
      destroy(){ nodes.forEach(({osc})=>{try{osc.stop();}catch{}}); try{ctx.close();}catch{} }
    };
  } catch{ return null; }
}

// ═══════════════════════════════════════════════════════════════════════════
//  VR TYPE
// ═══════════════════════════════════════════════════════════════════════════
type VRMode = 'off'|'drag'|'gyro'|'webxr';

// ═══════════════════════════════════════════════════════════════════════════
//  COMPONENT
// ═══════════════════════════════════════════════════════════════════════════
export default function Starfield() {
  const cvs       = useRef<HTMLCanvasElement>(null);
  const audioRef  = useRef<AudioSys|null>(null);
  const vrRef     = useRef<VRMode>('off');
  const hudRef    = useRef({fps:60,speed:0,warp:0,stars:STAR_MAX,gyro:false});
  const [vrMode,  setVRMode]  = useState<VRMode>('off');
  const [vrLabel, setVRLabel] = useState('ENTER VR');
  const [hasGyro, setHasGyro] = useState(false);
  const [hasXR,   setHasXR]   = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [hudData, setHudData] = useState(hudRef.current);
  const [hudVis,  setHudVis]  = useState(true);

  // ── Gyro debug state (shared between canvas engine and React display) ──
  const gyroDbgRef = useRef<{
    evtCount:number; alpha:number|null; beta:number|null; gamma:number|null;
    screenAngle:number; camYaw:number; camPitch:number; camRoll:number;
    isAbsolute:boolean; srcEvent:string;
  }>({evtCount:0,alpha:null,beta:null,gamma:null,screenAngle:0,camYaw:0,camPitch:0,camRoll:0,isAbsolute:false,srcEvent:'—'});
  const permRef = useRef<'unknown'|'granted'|'denied'|'na'>('unknown');
  const [gyroDbg,setGyroDbg] = useState(gyroDbgRef.current);

  // Detect capabilities
  useEffect(()=>{
    setHasGyro('DeviceOrientationEvent' in window);
    navigator.xr?.isSessionSupported('immersive-vr').then(ok=>setHasXR(ok)).catch(()=>{});
    // HUD: auto-hide after 5 seconds, reshow on interaction
    const t=setTimeout(()=>setHudVis(false),5000);
    const show=()=>{ setHudVis(true); clearTimeout(t); setTimeout(()=>setHudVis(false),4000); };
    window.addEventListener('mousemove',show); window.addEventListener('touchstart',show);
    return ()=>{ clearTimeout(t); window.removeEventListener('mousemove',show); window.removeEventListener('touchstart',show); };
  },[]);

  // HUD update timer
  useEffect(()=>{ const iv=setInterval(()=>setHudData({...hudRef.current}),300); return ()=>clearInterval(iv); },[]);

  // Gyro debug panel polling (active only when gyro mode is on)
  useEffect(()=>{
    if(vrMode!=='gyro') return;
    const iv=setInterval(()=>setGyroDbg({...gyroDbgRef.current}),120);
    return ()=>clearInterval(iv);
  },[vrMode]);

  useEffect(()=>{ vrRef.current=vrMode; },[vrMode]);

  const exitVR=useCallback(()=>{ vrRef.current='off'; setVRMode('off'); setVRLabel('ENTER VR'); },[]);
  const enterVR=useCallback(async()=>{
    if(vrRef.current!=='off'){exitVR();return;}
    if(hasXR&&navigator.xr){
      try{ const s=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local']});
        vrRef.current='webxr'; setVRMode('webxr'); setVRLabel('EXIT VR'); s.addEventListener('end',exitVR); return; }
      catch{}
    }
    if(hasGyro){
      if(typeof(DeviceOrientationEvent as any).requestPermission==='function'){
        try{ if(await(DeviceOrientationEvent as any).requestPermission()!=='granted'){fallback();return;} }catch{fallback();return;}
      }
      vrRef.current='gyro'; setVRMode('gyro'); setVRLabel('EXIT VR'); return;
    }
    fallback();
  },[hasXR,hasGyro,exitVR]);
  function fallback(){ vrRef.current='drag'; setVRMode('drag'); setVRLabel('EXIT VR'); }

  const toggleAudio=useCallback(()=>{
    if(!audioRef.current){
      const a=buildAudio(); audioRef.current=a; if(a) setAudioOn(true);
    } else {
      audioRef.current.destroy(); audioRef.current=null; setAudioOn(false);
    }
  },[]);

  // ══════════════════════════════════════════════════════════════════════
  //  CANVAS ENGINE
  // ══════════════════════════════════════════════════════════════════════
  useEffect(()=>{
    const canvas=cvs.current; if(!canvas) return;
    const ctx=canvas.getContext('2d',{alpha:false}); if(!ctx) return;

    let W=0,H=0,cx=0,cy=0,raf=0,lastT=0;

    // ── Camera state ──────────────────────────────────────────────────
    let camQ:Q=qId(), tgtQ:Q=qId(), calibQ:Q=qId();
    let gyroReady=false;
    let camYaw=0, camPitch=0, camRoll=0, tgtRoll=0;
    let fov=FOV_BASE;
    let prevYaw=0;

    // ── Flight ────────────────────────────────────────────────────────
    let speed=0; // starts at 0, ramps up during startup
    let warpRatio=0; let warping=false;

    // ── Startup fade ──────────────────────────────────────────────────
    let startupT=0; const STARTUP_DUR=3.2;
    let engineStarted=false;

    // ── Drag & mouse ─────────────────────────────────────────────────
    const drag={on:false,x:0,y:0,vx:0,vy:0};
    let mX=0,mY=0,swayT=0;

    // ── Keyboard ──────────────────────────────────────────────────────
    const keys:Record<string,boolean>={};
    function onKD(e:KeyboardEvent){ keys[e.code]=true; if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault(); }
    function onKU(e:KeyboardEvent){ keys[e.code]=false; }

    // ── Scroll (FOV) ─────────────────────────────────────────────────
    let fovTarget=FOV_BASE;
    function onWheel(e:WheelEvent){ fovTarget=Math.max(200,Math.min(600,fovTarget+e.deltaY*0.4)); e.preventDefault(); }

    // ── Stars ─────────────────────────────────────────────────────────
    const pool:Star[]=[];
    let activeStars=STAR_MAX;
    let fpsSamples:number[]=[];

    function spawnStar(s:Star,init=false){
      // z: in front for normal spawn; anywhere during init (including behind)
      if(init){ s.z=(Math.random()*2-1)*Z_FAR; }
      else { s.z=Z_FAR*(0.35+Math.random()*0.65); }
      // x,y: z-proportional spread — stars near camera are within FOV,
      // distant stars spread wider for 360° rotation coverage
      const zAbs=Math.max(20,Math.abs(s.z));
      s.x=(Math.random()*2-1)*Math.min(BOX_XY,2.5*zAbs);
      s.y=(Math.random()*2-1)*Math.min(BOX_XY,1.5*zAbs);
      s.first=true; s.px=0; s.py=0;
      s.size=0.4+Math.random()*Math.random()*2.6; // bias toward small
      s.bright=0.35+Math.random()*0.65;
      s.twOff=Math.random()*Math.PI*2;
      s.twSpd=0.4+Math.random()*1.8;
      const [r,g,b]=starColor(randTemp());
      s.r=r; s.g=g; s.b=b;
    }
    for(let i=0;i<STAR_MAX;i++){ const s={} as Star; spawnStar(s,true); pool.push(s); }

    // ── Comets / shooting stars ───────────────────────────────────────
    const comets:Comet[]=Array.from({length:6},()=>({
      active:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,life:0,maxLife:0,spx:0,spy:0,spActive:false
    }));
    let nextComet=4+Math.random()*10;

    function launchComet(){
      const c=comets.find(c=>!c.active); if(!c) return;
      // Start near camera, shoot across the sky
      const ang=Math.random()*Math.PI*2;
      const elvAng=(Math.random()-0.5)*Math.PI*0.8;
      c.x=(Math.random()-0.5)*BOX_XY*0.5;
      c.y=(Math.random()-0.5)*BOX_XY*0.3;
      c.z=Z_FAR*0.3+Math.random()*Z_FAR*0.4;
      const spd=1200+Math.random()*800;
      c.vx=Math.cos(ang)*Math.cos(elvAng)*spd;
      c.vy=Math.sin(elvAng)*spd;
      c.vz=Math.sin(ang)*Math.cos(elvAng)*spd;
      c.maxLife=0.6+Math.random()*0.9;
      c.life=c.maxLife;
      c.active=true; c.spActive=false;
    }

    // ── Resize ────────────────────────────────────────────────────────
    function resize(){
      W=canvas.width=window.innerWidth;
      H=canvas.height=window.innerHeight;
      cx=W/2; cy=H/2; mX=cx; mY=cy;
    }
    resize();
    window.addEventListener('resize',resize);

    // ── Input ─────────────────────────────────────────────────────────
    function onMM(e:MouseEvent){
      mX=e.clientX; mY=e.clientY;
      if(drag.on){ const dx=e.clientX-drag.x,dy=e.clientY-drag.y; drag.vx=dx*0.005; drag.vy=dy*0.005; drag.x=e.clientX; drag.y=e.clientY; applyDrag(); }
    }
    function onMD(e:MouseEvent){ drag.on=true; drag.x=e.clientX; drag.y=e.clientY; drag.vx=0; drag.vy=0; warping=true; }
    function onMU(){ drag.on=false; warping=false; }
    function onTS(e:TouchEvent){ drag.on=true; drag.x=e.touches[0].clientX; drag.y=e.touches[0].clientY; drag.vx=0; drag.vy=0; warping=true; }
    function onTM(e:TouchEvent){
      if(!drag.on) return;
      const dx=e.touches[0].clientX-drag.x,dy=e.touches[0].clientY-drag.y;
      drag.vx=dx*0.005; drag.vy=dy*0.005; drag.x=e.touches[0].clientX; drag.y=e.touches[0].clientY; applyDrag();
    }
    function onTE(){ drag.on=false; warping=false; }
    function applyDrag(){ tgtQ=qNorm(qMul(qMul(qAA(0,1,0,-drag.vx),qAA(1,0,0,drag.vy)),tgtQ)); }

    function onDO(e:DeviceOrientationEvent){
      if(vrRef.current!=='gyro') return;
      if(e.alpha==null||e.beta==null||e.gamma==null) return;
      let a=e.alpha,b=e.beta,g=e.gamma;
      const sa=window.screen.orientation?.angle??0;
      if(sa===90){const t=g;g=-b;b=t;} else if(sa===270||sa===-90){const t=g;g=b;b=-t;}
      const raw=qFromDO(a,b,g);
      if(!gyroReady){calibQ=qNorm({x:-raw.x,y:-raw.y,z:-raw.z,w:raw.w});gyroReady=true;hudRef.current.gyro=true;}
      tgtQ=qNorm(qMul(calibQ,raw));
    }
    function onRecalib(){ gyroReady=false; hudRef.current.gyro=false; camQ=qId(); tgtQ=qId(); }

    window.addEventListener('mousemove',  onMM);
    window.addEventListener('mousedown',  onMD);
    window.addEventListener('mouseup',    onMU);
    window.addEventListener('touchstart', onTS,{passive:true});
    window.addEventListener('touchmove',  onTM,{passive:true});
    window.addEventListener('touchend',   onTE);
    window.addEventListener('deviceorientation',onDO);
    window.addEventListener('vr-recalibrate',   onRecalib);
    window.addEventListener('keydown',    onKD);
    window.addEventListener('keyup',      onKU);
    canvas.addEventListener('wheel',      onWheel,{passive:false});

    // ══════════════════════════════════════════════════════════════════
    //  PROJECT helper (world→camera→screen)
    //  Returns [sx, sy, rz] or null if behind camera
    // ══════════════════════════════════════════════════════════════════
    function project(
      wx:number,wy:number,wz:number,
      sY:number,cY:number,sP:number,cP:number,sR:number,cR:number,
      localFov:number,vcx:number,vcy:number,eyeX:number
    ):[number,number,number]|null{
      // Yaw
      const x1=wx*cY-wz*sY, z1=wx*sY+wz*cY;
      // Pitch
      const y2=wy*cP-z1*sP, z2=wy*sP+z1*cP;
      // Roll
      const x3=x1*cR+y2*sR, y3=-x1*sR+y2*cR;
      if(z2<=NEAR_CLIP) return null;
      const sc=localFov/z2;
      return [vcx+(x3+eyeX)*sc, vcy+y3*sc, z2];
    }

    // ══════════════════════════════════════════════════════════════════
    //  DRAW PASS  (one eye / full screen)
    // ══════════════════════════════════════════════════════════════════
    function drawPass(
      sY:number,cY:number,sP:number,cP:number,sR:number,cR:number,
      localFov:number, ox:number,oy:number,vW:number,vH:number,
      eyeX:number, shkX:number,shkY:number, t:number, secondEye:boolean
    ){
      const vcx=ox+vW/2, vcy=oy+vH/2;
      ctx.save(); ctx.beginPath(); ctx.rect(ox,oy,vW,vH); ctx.clip();

      // ── Nebulas (sky-sphere, infinite parallax only from rotation) ──
      for(const nb of NEBULAS){
        const x1=nb.dx*cY-nb.dz*sY, z1=nb.dx*sY+nb.dz*cY;
        const y2=nb.dy*cP-z1*sP,    z2=nb.dy*sP+z1*cP;
        const x3=x1*cR+y2*sR,       y3=-x1*sR+y2*cR;
        if(z2<=0.05) continue;
        const nx=vcx+(x3/z2)*localFov, ny=vcy+(y3/z2)*localFov;
        const r=nb.angR*localFov;
        // Only draw if nebula centre or edge overlaps viewport
        if(nx+r<ox||nx-r>ox+vW||ny+r<oy||ny-r>oy+vH) continue;
        const aa=nb.alpha*(0.7+warpRatio*0.5);
        const g=ctx.createRadialGradient(nx,ny,0,nx,ny,r);
        g.addColorStop(0,   `rgba(${nb.cr},${nb.cg},${nb.cb},${aa})`);
        g.addColorStop(0.4, `rgba(${nb.cr},${nb.cg},${nb.cb},${aa*0.2})`);
        g.addColorStop(1,   `rgba(0,0,0,0)`);
        // Fill only the arc footprint — much cheaper than fillRect
        ctx.beginPath(); ctx.arc(nx,ny,r,0,Math.PI*2);
        ctx.fillStyle=g; ctx.fill();
      }

      // ── Stars ──────────────────────────────────────────────────────
      const count=secondEye?activeStars:activeStars;
      for(let i=0;i<count;i++){
        const s=pool[i];
        const p=project(s.x,s.y,s.z,sY,cY,sP,cP,sR,cR,localFov,vcx,vcy,eyeX);
        if(!p){ if(!secondEye){s.px=0;s.py=0;s.first=true;} continue; }
        const [sx,sy,rz]=p;
        const sx2=sx+shkX, sy2=sy+shkY;
        const mg=80;
        if(sx2<ox-mg||sx2>ox+vW+mg||sy2<oy-mg||sy2>oy+vH+mg){ if(!secondEye){s.px=sx2;s.py=sy2;} continue; }

        const depth=Math.max(0,1-rz/Z_FAR);
        const starR=Math.min(Math.max(0.25,s.size*(localFov/rz)*0.9),4.0);
        const twink=0.85+0.15*Math.sin(t*s.twSpd+s.twOff);
        const alpha=Math.min(1,s.bright*twink*(0.15+depth*0.85));
        const startupFade=Math.min(1,startupT*2.0);

        // Warp trails (only when warping AND first frame info is valid)
        if(!secondEye&&!s.first&&warpRatio>0.06&&s.px!==0){
          const dx=sx2-s.px,dy=sy2-s.py,dl=Math.hypot(dx,dy);
          if(dl>1.5){
            const ta=Math.min(0.9,alpha*warpRatio*Math.min(1,dl/8)*1.2);
            ctx.save();
            ctx.strokeStyle=`rgba(${s.r},${s.g},${s.b},${ta*startupFade})`;
            ctx.lineWidth=Math.max(0.3,starR*0.6);
            ctx.lineCap='round';
            ctx.beginPath(); ctx.moveTo(s.px,s.py); ctx.lineTo(sx2,sy2);
            ctx.stroke(); ctx.restore();
          }
        }

        // Star disc
        ctx.beginPath(); ctx.arc(sx2,sy2,starR,0,Math.PI*2);
        ctx.fillStyle=`rgba(${s.r},${s.g},${s.b},${alpha*startupFade})`;
        ctx.fill();

        // Glow — only for large / close stars (performance gate)
        if(starR>1.4&&depth>0.25){
          const gr=Math.min(starR*2.2,10);
          const grd=ctx.createRadialGradient(sx2,sy2,0,sx2,sy2,gr);
          grd.addColorStop(0,  `rgba(${s.r},${s.g},${s.b},${alpha*0.25*startupFade})`);
          grd.addColorStop(1,  `rgba(0,0,0,0)`);
          ctx.beginPath(); ctx.arc(sx2,sy2,gr,0,Math.PI*2);
          ctx.fillStyle=grd; ctx.fill();
        }

        if(!secondEye){ s.px=sx2; s.py=sy2; s.first=false; }
      }

      // ── Comets / shooting stars ────────────────────────────────────
      for(const c of comets){
        if(!c.active) continue;
        const p=project(c.x,c.y,c.z,sY,cY,sP,cP,sR,cR,localFov,vcx,vcy,eyeX);
        if(p){
          const [sx,sy]=p;
          const lt=c.life/c.maxLife;
          if(!secondEye&&c.spActive){
            ctx.save();
            ctx.strokeStyle=`rgba(255,250,230,${lt*0.85})`;
            ctx.lineWidth=Math.max(0.5,2*lt);
            ctx.lineCap='round';
            const grd=ctx.createLinearGradient(c.spx,c.spy,sx,sy);
            grd.addColorStop(0,'rgba(255,255,255,0)');
            grd.addColorStop(1,`rgba(220,240,255,${lt*0.9})`);
            ctx.strokeStyle=grd;
            ctx.beginPath(); ctx.moveTo(c.spx,c.spy); ctx.lineTo(sx,sy); ctx.stroke();
            ctx.restore();
          }
          if(!secondEye){ c.spx=sx; c.spy=sy; c.spActive=true; }
          // Head glow
          ctx.beginPath(); ctx.arc(sx,sy,Math.max(0.5,2.5*lt),0,Math.PI*2);
          ctx.fillStyle=`rgba(240,250,255,${lt*0.95})`; ctx.fill();
        } else {
          if(!secondEye){ c.spActive=false; }
        }
      }

      // ── Warp effects ───────────────────────────────────────────────
      if(warpRatio>0.05){
        // Centre glow
        const cg=ctx.createRadialGradient(vcx,vcy,0,vcx,vcy,Math.min(vW,vH)*0.38);
        cg.addColorStop(0,  `rgba(90,150,255,${0.10*warpRatio})`);
        cg.addColorStop(0.4,`rgba(60,100,200,${0.04*warpRatio})`);
        cg.addColorStop(1,  `rgba(0,0,0,0)`);
        ctx.fillStyle=cg; ctx.fillRect(ox,oy,vW,vH);
        // Chromatic aberration edges
        if(warpRatio>0.2){
          const ca=warpRatio*0.04;
          const lR=ctx.createLinearGradient(ox,0,ox+vW*0.18,0);
          lR.addColorStop(0,`rgba(255,30,30,${ca})`); lR.addColorStop(1,'rgba(0,0,0,0)');
          ctx.fillStyle=lR; ctx.fillRect(ox,oy,vW,vH);
          const lB=ctx.createLinearGradient(ox+vW,0,ox+vW*0.82,0);
          lB.addColorStop(0,`rgba(30,50,255,${ca})`); lB.addColorStop(1,'rgba(0,0,0,0)');
          ctx.fillStyle=lB; ctx.fillRect(ox,oy,vW,vH);
        }
      }

      // ── Vignette ───────────────────────────────────────────────────
      const vgA=0.45+warpRatio*0.25;
      const vg=ctx.createRadialGradient(vcx,vcy,Math.min(vW,vH)*0.18,vcx,vcy,Math.max(vW,vH)*0.80);
      vg.addColorStop(0,'rgba(0,0,0,0)');
      vg.addColorStop(1,`rgba(2,6,20,${vgA})`);
      ctx.fillStyle=vg; ctx.fillRect(ox,oy,vW,vH);

      ctx.restore();
    }

    // ══════════════════════════════════════════════════════════════════
    //  MAIN LOOP
    // ══════════════════════════════════════════════════════════════════
    function loop(now:number){
      raf=requestAnimationFrame(loop);
      const dt=Math.min((now-lastT)/16.667,4); lastT=now;
      const t=now*0.001;

      // Startup sequence
      startupT+=dt*(16.667/1000)*60; // in real seconds
      if(!engineStarted&&startupT>1.5){ engineStarted=true; }

      // FPS adaptive star count
      fpsSamples.push(dt>0?60/dt:60);
      if(fpsSamples.length>45){ fpsSamples.shift(); const avg=fpsSamples.reduce((a,b)=>a+b)/fpsSamples.length; if(avg<48&&activeStars>1200) activeStars=Math.max(1200,activeStars-50); else if(avg>56&&activeStars<STAR_MAX) activeStars=Math.min(STAR_MAX,activeStars+30); }

      const mode=vrRef.current;
      const isGyro=mode==='gyro';
      const isStereo=mode==='drag'||mode==='gyro'||mode==='webxr';

      // ── Keyboard input → camera (disabled in gyro mode) ──────────
      if(!isGyro){
        const kSpd=0.022*dt;
        if(keys['KeyA']||keys['ArrowLeft'])  tgtQ=qNorm(qMul(qAA(0,1,0, kSpd),tgtQ));
        if(keys['KeyD']||keys['ArrowRight']) tgtQ=qNorm(qMul(qAA(0,1,0,-kSpd),tgtQ));
        if(keys['KeyW']||keys['ArrowUp'])    tgtQ=qNorm(qMul(qAA(1,0,0,-kSpd),tgtQ));
        if(keys['KeyS']||keys['ArrowDown'])  tgtQ=qNorm(qMul(qAA(1,0,0, kSpd),tgtQ));
        if(keys['KeyQ']) tgtRoll-=kSpd*0.7;
        if(keys['KeyE']) tgtRoll+=kSpd*0.7;
      }
      // Warp from Space key
      if(keys['Space']) warping=true; else if(!drag.on) warping=false;

      // ── Drag inertia + mouse parallax ───────────────────────────
      if(!isGyro&&!drag.on){
        drag.vx*=0.88; drag.vy*=0.88;
        if(Math.abs(drag.vx)>0.00003||Math.abs(drag.vy)>0.00003) applyDrag();
        if(mode==='off'){
          const nx=(mX-cx)/(cx||1), ny=(mY-cy)/(cy||1);
          tgtQ=qNorm(qMul(qMul(qAA(0,1,0,-nx*0.0018*dt),qAA(1,0,0,ny*0.0012*dt)),tgtQ));
        }
      }

      // ── Idle sway ─────────────────────────────────────────────────
      if(!isGyro){
        swayT+=0.0025*dt;
        tgtQ=qNorm(qMul(qMul(
          qAA(0,1,0,Math.sin(swayT*0.6)*0.0006*dt),
          qAA(1,0,0,Math.cos(swayT*0.4)*0.0004*dt)
        ),tgtQ));
      }

      // ── Roll: auto-bank from yaw rate + tgt ────────────────────
      const dYaw=camYaw-prevYaw; prevYaw=camYaw;
      tgtRoll+=dYaw*3.5; tgtRoll*=Math.pow(0.92,dt);
      camRoll+=(tgtRoll-camRoll)*0.055*dt; camRoll=Math.max(-0.45,Math.min(0.45,camRoll));

      // ── FOV smooth ────────────────────────────────────────────────
      fov+=(fovTarget-fov)*0.06*dt;

      // ── Camera slerp ──────────────────────────────────────────────
      // Gyro needs much higher tracking speed to avoid perceived lag in VR
      const slerpF=isGyro?0.55:0.055;
      camQ=qNorm(qSlerp(camQ,tgtQ,Math.min(1,slerpF*dt*60)));

      // Extract yaw/pitch
      const fwd=qRotV(camQ,[0,0,1]);
      camYaw  = Math.atan2(fwd[0],fwd[2]);
      camPitch= Math.atan2(-fwd[1],Math.hypot(fwd[0],fwd[2]));

      // ── Warp ──────────────────────────────────────────────────────
      warpRatio=warping?Math.min(1,warpRatio+0.065*dt):Math.max(0,warpRatio-0.045*dt);
      const tSpd=engineStarted?(SPD_CRUISE+(SPD_WARP-SPD_CRUISE)*warpRatio):0;
      speed+=(tSpd-speed)*(engineStarted?0.05:0.01)*dt;

      // Update audio
      if(audioRef.current) audioRef.current.setWarp(warpRatio);

      // ── Move stars ────────────────────────────────────────────────
      for(let i=0;i<activeStars;i++){
        const s=pool[i];
        s.z-=speed*dt;
        // Recycle stars that went way behind, or way ahead
        if(s.z<-(Z_FAR+200)) spawnStar(s,false);
        if(s.z> Z_FAR+100)   spawnStar(s,false); // shouldn't happen, safety valve
      }

      // ── Update comets ─────────────────────────────────────────────
      nextComet-=dt*(16.667/1000)*60*(1/60); // decrement by real seconds
      if(nextComet<=0){ launchComet(); nextComet=8+Math.random()*18; }
      const dtSec=dt*(16.667/1000)*60*(1/60);
      for(const c of comets){
        if(!c.active) continue;
        c.life-=dtSec; c.x+=c.vx*dtSec; c.y+=c.vy*dtSec; c.z+=c.vz*dtSec;
        if(c.life<=0) c.active=false;
      }

      // ── HUD data ──────────────────────────────────────────────────
      const fps=dt>0?Math.round(60/dt):60;
      hudRef.current={fps,speed:Math.round(speed),warp:Math.round(warpRatio*100),stars:activeStars,gyro:gyroReady};

      // ── Camera trig ───────────────────────────────────────────────
      const sY=Math.sin(camYaw),   cY=Math.cos(camYaw);
      const sP=Math.sin(camPitch), cP=Math.cos(camPitch);
      const sR=Math.sin(camRoll),  cR=Math.cos(camRoll);
      const lFov=fov*(1-warpRatio*0.14);
      const shk=warpRatio*3.0;
      const shkX=(Math.random()-0.5)*shk, shkY=(Math.random()-0.5)*shk*0.4;

      // ── Clear canvas ──────────────────────────────────────────────
      const clearAlpha=warping?0.16:1.0;
      if(clearAlpha>=1){ ctx.fillStyle='#03091a'; ctx.fillRect(0,0,W,H); }
      else { ctx.fillStyle=`rgba(3,9,26,${clearAlpha})`; ctx.fillRect(0,0,W,H); }

      // ── Render ────────────────────────────────────────────────────
      if(isStereo){
        drawPass(sY,cY,sP,cP,sR,cR,lFov*0.52, 0,0,W/2,H,-28,shkX,shkY,t,false);
        drawPass(sY,cY,sP,cP,sR,cR,lFov*0.52, W/2,0,W/2,H,+28,shkX,shkY,t,true);
        ctx.fillStyle='#000'; ctx.fillRect(W/2-1,0,2,H);
        ctx.fillStyle='rgba(10,20,50,0.92)';
        ctx.beginPath(); ctx.ellipse(W/2,H*0.88,14,26,0,0,Math.PI*2); ctx.fill();
      } else {
        drawPass(sY,cY,sP,cP,sR,cR,lFov, 0,0,W,H,0,shkX,shkY,t,false);
      }

      // ── Cinematic startup fade-out ─────────────────────────────────
      const sf=Math.max(0,1-startupT/STARTUP_DUR);
      if(sf>0){ ctx.fillStyle=`rgba(0,0,0,${sf})`; ctx.fillRect(0,0,W,H); }
    }

    requestAnimationFrame(t2=>{lastT=t2;loop(t2);});

    return ()=>{
      cancelAnimationFrame(raf);
      window.removeEventListener('resize',            resize);
      window.removeEventListener('mousemove',         onMM);
      window.removeEventListener('mousedown',         onMD);
      window.removeEventListener('mouseup',           onMU);
      window.removeEventListener('touchstart',        onTS);
      window.removeEventListener('touchmove',         onTM);
      window.removeEventListener('touchend',          onTE);
      window.removeEventListener('deviceorientation', onDO);
      window.removeEventListener('vr-recalibrate',    onRecalib);
      window.removeEventListener('keydown',           onKD);
      window.removeEventListener('keyup',             onKU);
      canvas.removeEventListener('wheel',             onWheel);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  // Clean up audio on unmount
  useEffect(()=>()=>{ audioRef.current?.destroy(); },[]);

  // ══════════════════════════════════════════════════════════════════
  //  JSX
  // ══════════════════════════════════════════════════════════════════
  const hint = vrMode==='gyro'  ? 'GYRO ACTIVE'
             : vrMode==='drag'  ? 'DRAG TO LOOK'
             : vrMode==='webxr' ? 'HEADSET ACTIVE'
             : hasGyro          ? 'PHONE VR READY'
             : hasXR            ? 'XR READY'
             : 'CLICK & HOLD TO WARP';

  const mono:React.CSSProperties={fontFamily:'monospace',letterSpacing:'0.12em'};
  const dimTxt='rgba(100,180,255,0.55)';
  const btnBase:React.CSSProperties={...mono,fontSize:10,letterSpacing:'0.16em',padding:'5px 12px',borderRadius:3,cursor:'pointer',textTransform:'uppercase',backdropFilter:'blur(6px)',border:'1px solid rgba(100,180,255,0.2)',background:'rgba(5,15,40,0.5)',color:'rgba(140,210,255,0.8)'};

  return (
    <>
      {/* Canvas */}
      <canvas ref={cvs} style={{position:'fixed',inset:0,zIndex:-1,display:'block',background:'#03091a',cursor:vrMode!=='off'?'none':'default'}} />

      {/* HUD — top-left */}
      {hudVis&&(
        <div style={{position:'fixed',top:68,left:18,zIndex:120,pointerEvents:'none',
          background:'rgba(2,8,25,0.55)',border:'1px solid rgba(80,160,255,0.14)',
          borderRadius:5,padding:'9px 14px',backdropFilter:'blur(8px)'}}>
          <div style={{...mono,fontSize:9,color:dimTxt,marginBottom:5,letterSpacing:'0.2em'}}>SHIP SYSTEMS</div>
          {[
            ['FPS',  `${hudData.fps}`],
            ['SPD',  `${hudData.speed} u/s`],
            ['WARP', `${hudData.warp}%`],
            ['STAR', `${hudData.stars}`],
          ].map(([k,v])=>(
            <div key={k} style={{display:'flex',gap:12,justifyContent:'space-between',marginBottom:2}}>
              <span style={{...mono,fontSize:9,color:'rgba(80,140,220,0.55)'}}>{k}</span>
              <span style={{...mono,fontSize:9,color:'rgba(160,220,255,0.85)'}}>{v}</span>
            </div>
          ))}
          {hudData.gyro&&<div style={{...mono,fontSize:8,color:'rgba(80,220,120,0.65)',marginTop:4}}>● GYRO</div>}
        </div>
      )}

      {/* Controls — bottom-right */}
      <div style={{position:'fixed',bottom:20,right:20,zIndex:200,display:'flex',flexDirection:'column',alignItems:'flex-end',gap:6,pointerEvents:'auto'}}>
        <span style={{...mono,fontSize:8,color:vrMode!=='off'?'rgba(80,220,120,0.6)':dimTxt}}>{hint}</span>

        <div style={{display:'flex',gap:6}}>
          {/* Audio toggle */}
          <button onClick={toggleAudio} style={{...btnBase,fontSize:9,padding:'4px 10px',
            background:audioOn?'rgba(80,220,120,0.07)':'rgba(5,15,40,0.5)',
            border:`1px solid ${audioOn?'rgba(80,220,120,0.3)':'rgba(100,180,255,0.2)'}`,
            color:audioOn?'rgba(80,220,120,0.8)':'rgba(140,210,255,0.6)'}}>
            {audioOn?'🔊':'🔇'}
          </button>

          {/* VR toggle */}
          <button onClick={enterVR} data-testid="button-enter-vr" style={{...btnBase,
            background:vrMode!=='off'?'rgba(80,220,120,0.07)':'rgba(5,15,40,0.5)',
            border:`1px solid ${vrMode!=='off'?'rgba(80,220,120,0.3)':'rgba(100,180,255,0.2)'}`,
            color:vrMode!=='off'?'rgba(80,220,120,0.85)':'rgba(140,210,255,0.8)'}}>
            {vrLabel}
          </button>
        </div>

        {vrMode==='gyro'&&(
          <button onClick={()=>window.dispatchEvent(new Event('vr-recalibrate'))}
            style={{...btnBase,fontSize:8,padding:'3px 9px',color:'rgba(255,180,60,0.75)',border:'1px solid rgba(255,180,60,0.22)',background:'rgba(60,30,0,0.4)'}}>
            RECALIBRATE
          </button>
        )}
      </div>

      {/* Keyboard hint — bottom-center, subtle */}
      <div style={{position:'fixed',bottom:22,left:'50%',transform:'translateX(-50%)',zIndex:100,pointerEvents:'none',
        ...mono,fontSize:8,color:'rgba(70,130,210,0.35)',letterSpacing:'0.14em'}}>
        WASD · Q/E ROLL · SCROLL ZOOM · HOLD TO WARP
      </div>

      {/* VR mode banner */}
      {vrMode!=='off'&&(
        <div style={{position:'fixed',top:68,left:'50%',transform:'translateX(-50%)',zIndex:150,pointerEvents:'none',
          ...mono,fontSize:9,color:'rgba(100,190,255,0.45)',letterSpacing:'0.14em'}}>
          {vrMode==='gyro'?'ROTATE DEVICE · HOLD TO WARP':vrMode==='drag'?'DRAG TO LOOK · HOLD TO WARP':'HEADSET ACTIVE'}
        </div>
      )}
    </>
  );
}
