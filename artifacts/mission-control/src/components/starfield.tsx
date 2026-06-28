import { useEffect, useRef, useState, useCallback } from 'react';

// ─── Quaternion math (gimbal-lock-free orientation) ───────────────────────
interface Q { x: number; y: number; z: number; w: number }
const qId = (): Q => ({ x: 0, y: 0, z: 0, w: 1 });
const qNorm = (q: Q): Q => {
  const l = Math.sqrt(q.x*q.x + q.y*q.y + q.z*q.z + q.w*q.w) || 1;
  return { x: q.x/l, y: q.y/l, z: q.z/l, w: q.w/l };
};
const qMul = (a: Q, b: Q): Q => ({
  x:  a.w*b.x + a.x*b.w + a.y*b.z - a.z*b.y,
  y:  a.w*b.y - a.x*b.z + a.y*b.w + a.z*b.x,
  z:  a.w*b.z + a.x*b.y - a.y*b.x + a.z*b.w,
  w:  a.w*b.w - a.x*b.x - a.y*b.y - a.z*b.z,
});
const qAA = (ax: number, ay: number, az: number, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return { x: ax*s, y: ay*s, z: az*s, w: Math.cos(angle / 2) };
};
const qSlerp = (a: Q, b: Q, t: number): Q => {
  let bx=b.x, by=b.y, bz=b.z, bw=b.w;
  let dot = a.x*bx + a.y*by + a.z*bz + a.w*bw;
  if (dot < 0) { bx=-bx; by=-by; bz=-bz; bw=-bw; dot=-dot; }
  if (dot > 0.9995) return qNorm({ x:a.x+(bx-a.x)*t, y:a.y+(by-a.y)*t, z:a.z+(bz-a.z)*t, w:a.w+(bw-a.w)*t });
  const th0=Math.acos(dot), th=th0*t, s0=Math.cos(th)-dot*Math.sin(th)/Math.sin(th0), s1=Math.sin(th)/Math.sin(th0);
  return { x:s0*a.x+s1*bx, y:s0*a.y+s1*by, z:s0*a.z+s1*bz, w:s0*a.w+s1*bw };
};
const qRotV = (q: Q, v: [number,number,number]): [number,number,number] => {
  const {x,y,z,w}=q, [vx,vy,vz]=v;
  const tx=2*(y*vz-z*vy), ty=2*(z*vx-x*vz), tz=2*(x*vy-y*vx);
  return [vx+w*tx+y*tz-z*ty, vy+w*ty+z*tx-x*tz, vz+w*tz+x*ty-y*tx];
};
// Yaw/pitch from forward vector
const fwdToYP = (f: [number,number,number]): [number,number] => {
  const [fx,,fz] = f;
  return [Math.atan2(fx, fz), Math.atan2(-f[1], Math.sqrt(fx*fx+fz*fz))];
};
// Device orientation → quaternion (ZXY)
const qFromDO = (a: number, b: number, g: number): Q => {
  const D = Math.PI/180;
  return qNorm(qMul(qAA(0,0,1,a*D), qMul(qAA(1,0,0,b*D), qAA(0,1,0,g*D))));
};

// ─── Star pool ────────────────────────────────────────────────────────────
interface Star {
  x: number; y: number; z: number;
  px: number; py: number; first: boolean;
  size: number; bright: number;
  twOff: number; twSpd: number;
  r: number; g: number; b: number;
}
const PAL = [[220,235,255],[255,250,230],[180,215,255],[255,255,255],[210,240,255]];
const N        = 3000;     // total stars
const Z_FAR    = 1600;     // max spawn depth
const Z_NEAR   = 40;       // min spawn depth
const FOCAL    = 400;      // perspective focal length
const SPD_NORM = 2.0;      // normal flight speed
const SPD_WARP = 140;      // warp speed

type VRMode = 'off' | 'drag' | 'gyro' | 'webxr';

export default function Starfield() {
  const cvs  = useRef<HTMLCanvasElement>(null);
  const [vrMode,  setVRMode]  = useState<VRMode>('off');
  const [vrLabel, setVRLabel] = useState('ENTER VR');
  const [hasGyro, setHasGyro] = useState(false);
  const [hasXR,   setHasXR]   = useState(false);
  const vrRef = useRef<VRMode>('off');

  // Detect capabilities
  useEffect(() => {
    setHasGyro('DeviceOrientationEvent' in window);
    navigator.xr?.isSessionSupported('immersive-vr').then(ok => setHasXR(ok)).catch(()=>{});
  }, []);

  // Keep ref in sync
  useEffect(() => { vrRef.current = vrMode; }, [vrMode]);

  const exitVR = useCallback(() => {
    vrRef.current = 'off'; setVRMode('off'); setVRLabel('ENTER VR');
  }, []);

  const enterVR = useCallback(async () => {
    if (vrRef.current !== 'off') { exitVR(); return; }
    // 1. WebXR
    if (hasXR && navigator.xr) {
      try {
        const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local'] });
        vrRef.current='webxr'; setVRMode('webxr'); setVRLabel('EXIT VR');
        s.addEventListener('end', exitVR);
        return;
      } catch { /* fall through */ }
    }
    // 2. Gyro
    if (hasGyro) {
      if (typeof (DeviceOrientationEvent as any).requestPermission === 'function') {
        try { if (await (DeviceOrientationEvent as any).requestPermission() !== 'granted') { goFallback(); return; } }
        catch { goFallback(); return; }
      }
      vrRef.current='gyro'; setVRMode('gyro'); setVRLabel('EXIT VR'); return;
    }
    goFallback();
  }, [hasXR, hasGyro, exitVR]);

  function goFallback() { vrRef.current='drag'; setVRMode('drag'); setVRLabel('EXIT VR'); }

  // ── Canvas engine ─────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = cvs.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;

    let W=0, H=0, cx=0, cy=0, raf=0, lastT=0;

    // Camera quaternion state
    let camQ: Q = qId(), tgtQ: Q = qId(), calibQ: Q = qId();
    let gyroReady = false;
    let camYaw = 0, camPitch = 0;

    // Flight
    let speed = SPD_NORM, warpRatio = 0, warping = false;

    // Drag
    const drag = { on: false, x: 0, y: 0, vx: 0, vy: 0 };

    // Mouse (for gentle non-VR parallax)
    let mX = 0, mY = 0, swayT = 0;

    // ── Stars ─────────────────────────────────────────────────────────────
    const pool: Star[] = [];

    function spawn(s: Star, init = false) {
      // Depth: random across full range on init, far half otherwise
      s.z = init
        ? Z_NEAR + Math.random() * Z_FAR
        : Z_FAR  * (0.4 + Math.random() * 0.6);

      // Angular position: uniform in ±68° H and ±52° V
      // tan(68°)≈2.5, tan(52°)≈1.28  → good screen coverage + rotation headroom
      const maxH = 2.5, maxV = 1.28;
      s.x = (Math.random() * 2 - 1) * maxH * s.z;
      s.y = (Math.random() * 2 - 1) * maxV * s.z;

      s.first  = true;
      s.px     = 0; s.py = 0;
      s.size   = 0.5 + Math.random() * 1.6;
      s.bright = 0.4 + Math.random() * 0.6;
      s.twOff  = Math.random() * Math.PI * 2;
      s.twSpd  = 0.5 + Math.random() * 2.0;
      const p  = PAL[Math.floor(Math.random() * PAL.length)];
      s.r=p[0]; s.g=p[1]; s.b=p[2];
    }

    for (let i=0;i<N;i++){ const s={} as Star; spawn(s,true); pool.push(s); }

    // ── Resize ────────────────────────────────────────────────────────────
    function resize() {
      W=canvas.width=window.innerWidth; H=canvas.height=window.innerHeight;
      cx=W/2; cy=H/2; mX=cx; mY=cy;
    }
    resize();
    window.addEventListener('resize', resize);

    // ── Input handlers ────────────────────────────────────────────────────
    function onMM(e: MouseEvent) {
      mX=e.clientX; mY=e.clientY;
      if (drag.on) {
        const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
        drag.vx=dx*0.005; drag.vy=dy*0.005;
        drag.x=e.clientX; drag.y=e.clientY;
        tgtQ=qNorm(qMul(qMul(qAA(0,1,0,-drag.vx), qAA(1,0,0,drag.vy)), tgtQ));
      }
    }
    function onMD(e: MouseEvent) { drag.on=true; drag.x=e.clientX; drag.y=e.clientY; drag.vx=0; drag.vy=0; warping=true; }
    function onMU() { drag.on=false; warping=false; }

    function onTS(e: TouchEvent) {
      drag.on=true; drag.x=e.touches[0].clientX; drag.y=e.touches[0].clientY;
      drag.vx=0; drag.vy=0; warping=true;
    }
    function onTM(e: TouchEvent) {
      if (!drag.on) return;
      const dx=e.touches[0].clientX-drag.x, dy=e.touches[0].clientY-drag.y;
      drag.vx=dx*0.005; drag.vy=dy*0.005;
      drag.x=e.touches[0].clientX; drag.y=e.touches[0].clientY;
      tgtQ=qNorm(qMul(qMul(qAA(0,1,0,-drag.vx), qAA(1,0,0,drag.vy)), tgtQ));
    }
    function onTE() { drag.on=false; warping=false; }

    function onDO(e: DeviceOrientationEvent) {
      if (e.alpha==null || e.beta==null || e.gamma==null) return;
      let a=e.alpha, b=e.beta, g=e.gamma;
      const sa = window.screen.orientation?.angle ?? 0;
      if (sa===90)  { const t=g; g=-b; b=t; }
      else if (sa===270||sa===-90) { const t=g; g=b; b=-t; }
      const raw = qFromDO(a, b, g);
      if (!gyroReady) { calibQ=qNorm({x:-raw.x,y:-raw.y,z:-raw.z,w:raw.w}); gyroReady=true; }
      tgtQ = qNorm(qMul(calibQ, raw));
    }

    function onRecalib() { gyroReady=false; }

    window.addEventListener('mousemove',        onMM);
    window.addEventListener('mousedown',        onMD);
    window.addEventListener('mouseup',          onMU);
    window.addEventListener('touchstart',       onTS, { passive:true });
    window.addEventListener('touchmove',        onTM, { passive:true });
    window.addEventListener('touchend',         onTE);
    window.addEventListener('deviceorientation', onDO);
    window.addEventListener('vr-recalibrate',   onRecalib);

    // ── Draw one star pass into a viewport rect ───────────────────────────
    function drawPass(
      sinY: number, cosY: number, sinP: number, cosP: number,
      fov: number, ox: number, oy: number, vW: number, vH: number,
      eyeX: number, shkX: number, shkY: number,
      t: number, isSecondEye: boolean,
    ) {
      ctx.save();
      ctx.rect(ox, oy, vW, vH);
      ctx.clip();
      const vcx=ox+vW/2, vcy=oy+vH/2;

      for (const s of pool) {
        // ── Rotate star into camera space ──────────────────────────────
        // Yaw (around Y):  x' = x·cosY - z·sinY,  z' = x·sinY + z·cosY
        const rx0=s.x, rz0=s.z;
        const rx1 = rx0*cosY - rz0*sinY;
        const rz1 = rx0*sinY + rz0*cosY;
        // Pitch (around X): y' = y·cosP - z'·sinP, z'' = y·sinP + z'·cosP
        const ry0=s.y;
        const ry1 = ry0*cosP - rz1*sinP;
        const rz2 = ry0*sinP + rz1*cosP;

        if (rz2 <= 1) continue;           // behind camera

        const sc  = fov / rz2;
        const sx  = vcx + (rx1 + eyeX) * sc + shkX;
        const sy  = vcy +  ry1          * sc + shkY;

        const mg=60;
        if (sx<ox-mg||sx>ox+vW+mg||sy<oy-mg||sy>oy+vH+mg) {
          if (!s.first && !isSecondEye) { s.px=sx; s.py=sy; }
          continue;
        }

        const depth  = 1 - rz2/Z_FAR;
        const starR  = Math.min(Math.max(0.3, s.size * sc * 0.9), 3.5);   // cap at 3.5px
        const twink  = 0.87 + 0.13*Math.sin(t*s.twSpd+s.twOff);
        const alpha  = Math.min(1, s.bright * twink * (0.2 + depth*0.8));

        // Trail during warp
        if (!s.first && !isSecondEye && warpRatio > 0.08) {
          const dx=sx-s.px, dy=sy-s.py, dl=Math.sqrt(dx*dx+dy*dy);
          if (dl > 2) {
            const ta = Math.min(0.85, alpha*warpRatio*0.7*Math.min(1,dl/10));
            ctx.save();
            ctx.strokeStyle=`rgba(${s.r},${s.g},${s.b},${ta})`;
            ctx.lineWidth=Math.max(0.4,starR*0.65);
            ctx.lineCap='round';
            ctx.beginPath(); ctx.moveTo(s.px,s.py); ctx.lineTo(sx,sy);
            ctx.stroke(); ctx.restore();
          }
        }

        // Star core
        ctx.beginPath();
        ctx.arc(sx,sy,starR,0,Math.PI*2);
        ctx.fillStyle=`rgba(${s.r},${s.g},${s.b},${alpha})`;
        ctx.fill();

        // Soft glow for nearby / bright stars — capped so close stars don't bloat
        if (starR>0.9 || depth>0.4) {
          const gr=Math.min(starR*(2.0+depth*1.5), 14);
          const grd=ctx.createRadialGradient(sx,sy,0,sx,sy,gr);
          grd.addColorStop(0,  `rgba(${s.r},${s.g},${s.b},${alpha*0.3})`);
          grd.addColorStop(0.5,`rgba(${s.r},${s.g},${s.b},${alpha*0.07})`);
          grd.addColorStop(1,  `rgba(${s.r},${s.g},${s.b},0)`);
          ctx.beginPath(); ctx.arc(sx,sy,gr,0,Math.PI*2);
          ctx.fillStyle=grd; ctx.fill();
        }

        // Update trail origin (left/mono eye only)
        if (!isSecondEye) { s.px=sx; s.py=sy; s.first=false; }
      }

      // Vignette
      const va=0.38+warpRatio*0.28;
      const vg=ctx.createRadialGradient(vcx,vcy,Math.min(vW,vH)*0.2,vcx,vcy,Math.max(vW,vH)*0.82);
      vg.addColorStop(0,'rgba(0,0,0,0)');
      vg.addColorStop(1,`rgba(0,4,18,${va})`);
      ctx.fillStyle=vg; ctx.fillRect(ox,oy,vW,vH);

      ctx.restore();
    }

    // ── Main loop ──────────────────────────────────────────────────────────
    function draw(now: number) {
      raf=requestAnimationFrame(draw);
      const dt=Math.min((now-lastT)/16.667, 3);
      lastT=now;

      const mode=vrRef.current;
      const isStereo = mode==='drag'||mode==='gyro'||mode==='webxr';
      const isGyro   = mode==='gyro';

      // ── Camera updates ─────────────────────────────────────────────────
      if (!isGyro) {
        // Drag inertia
        if (!drag.on) {
          drag.vx*=0.91; drag.vy*=0.91;
          if (Math.abs(drag.vx)>0.00005||Math.abs(drag.vy)>0.00005) {
            tgtQ=qNorm(qMul(qMul(qAA(0,1,0,-drag.vx*dt),qAA(1,0,0,drag.vy*dt)), tgtQ));
          }
          // Gentle mouse parallax in normal mode
          if (mode==='off') {
            const nx=(mX-cx)/(cx||1), ny=(mY-cy)/(cy||1);
            tgtQ=qNorm(qMul(qMul(qAA(0,1,0,-nx*0.0022*dt),qAA(1,0,0,ny*0.0015*dt)), tgtQ));
          }
        }
        // Idle sway
        swayT+=0.003*dt;
        tgtQ=qNorm(qMul(qMul(
          qAA(0,1,0, Math.sin(swayT*0.7)*0.0007*dt),
          qAA(1,0,0, Math.cos(swayT*0.5)*0.0004*dt)
        ), tgtQ));
      }

      // Slerp
      const sf = isGyro ? 0.22 : 0.055;
      camQ=qNorm(qSlerp(camQ, tgtQ, Math.min(1, sf*dt*60)));

      // Extract yaw/pitch
      const fwd=qRotV(camQ,[0,0,1]); // forward is +Z in our world
      [camYaw, camPitch]=fwdToYP(fwd);

      // ── Warp ───────────────────────────────────────────────────────────
      warpRatio = warping
        ? Math.min(1, warpRatio+0.07*dt)
        : Math.max(0, warpRatio-0.04*dt);
      const tSpd=SPD_NORM+(SPD_WARP-SPD_NORM)*warpRatio;
      speed+=(tSpd-speed)*0.055*dt;

      // Advance stars along +Z (camera moves into the scene)
      for (const s of pool) {
        s.z-=speed*dt;
        if (s.z<=1) spawn(s, false);
      }

      // ── Projection matrices ────────────────────────────────────────────
      // NOTE: positive yaw = looking right, stars to right come into view
      const sinY=Math.sin(camYaw),   cosY=Math.cos(camYaw);
      const sinP=Math.sin(camPitch), cosP=Math.cos(camPitch);

      const fov=FOCAL*(1-warpRatio*0.15);
      const shk=warpRatio*2.5;
      const shkX=(Math.random()-0.5)*shk, shkY=(Math.random()-0.5)*shk*0.4;

      // ── Clear (with trail persistence for warp) ────────────────────────
      ctx.fillStyle=`rgba(3,10,22,${warping?0.20:0.78})`;
      ctx.fillRect(0,0,W,H);

      // Warp centre glow
      if (warpRatio>0.02) {
        const gcx=isStereo?W/4:cx;
        const draw_glow=(x:number)=>{
          const g=ctx.createRadialGradient(x,cy,0,x,cy,Math.min(W,H)*0.45);
          g.addColorStop(0,`rgba(70,150,255,${0.07*warpRatio})`);
          g.addColorStop(1,'rgba(0,0,0,0)');
          ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
        };
        draw_glow(gcx);
        if (isStereo) draw_glow(W*0.75);
      }

      const t=now*0.001;

      if (isStereo) {
        // Left eye — negative IPD offset
        drawPass(sinY,cosY,sinP,cosP, fov*0.52, 0,   0, W/2, H, -26, shkX,shkY, t, false);
        // Right eye — positive IPD offset
        drawPass(sinY,cosY,sinP,cosP, fov*0.52, W/2, 0, W/2, H, +26, shkX,shkY, t, true);
        // Centre divider + nose bridge
        ctx.fillStyle='#000'; ctx.fillRect(W/2-1,0,2,H);
        ctx.fillStyle='rgba(15,30,60,0.9)';
        ctx.beginPath(); ctx.ellipse(W/2,H*0.87,16,28,0,0,Math.PI*2); ctx.fill();
      } else {
        drawPass(sinY,cosY,sinP,cosP, fov, 0,0,W,H, 0, shkX,shkY, t, false);
      }
    }

    requestAnimationFrame(t=>{ lastT=t; draw(t); });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize',           resize);
      window.removeEventListener('mousemove',        onMM);
      window.removeEventListener('mousedown',        onMD);
      window.removeEventListener('mouseup',          onMU);
      window.removeEventListener('touchstart',       onTS);
      window.removeEventListener('touchmove',        onTM);
      window.removeEventListener('touchend',         onTE);
      window.removeEventListener('deviceorientation', onDO);
      window.removeEventListener('vr-recalibrate',   onRecalib);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hint = vrMode==='gyro'  ? 'GYRO ACTIVE — ROTATE DEVICE'
             : vrMode==='drag'  ? 'DRAG TO LOOK AROUND'
             : vrMode==='webxr' ? 'HEADSET ACTIVE'
             : hasGyro          ? 'PHONE VR READY'
             : hasXR            ? 'XR HEADSET READY'
             : 'SPLIT-SCREEN MODE';

  return (
    <>
      <canvas ref={cvs} style={{
        position:'fixed', inset:0, zIndex:-1, display:'block',
        cursor: vrMode!=='off' ? 'none' : 'crosshair',
        background:'#030a16',
      }} />

      {/* VR button — bottom-right */}
      <div style={{
        position:'fixed', bottom:22, right:22, zIndex:200,
        display:'flex', flexDirection:'column', alignItems:'flex-end', gap:5,
        pointerEvents:'auto',
      }}>
        <span style={{
          fontFamily:'monospace', fontSize:9, letterSpacing:'0.12em',
          color: vrMode!=='off' ? 'rgba(80,220,120,0.65)' : 'rgba(100,160,255,0.45)',
          textTransform:'uppercase',
        }}>{hint}</span>

        <button onClick={enterVR} data-testid="button-enter-vr" style={{
          fontFamily:'monospace', fontSize:11, letterSpacing:'0.18em',
          padding:'6px 14px',
          background: vrMode!=='off' ? 'rgba(80,220,120,0.07)' : 'rgba(100,160,255,0.05)',
          border:`1px solid ${vrMode!=='off' ? 'rgba(80,220,120,0.35)' : 'rgba(100,160,255,0.22)'}`,
          color: vrMode!=='off' ? 'rgba(80,220,120,0.85)' : 'rgba(160,210,255,0.75)',
          borderRadius:3, cursor:'pointer', textTransform:'uppercase',
          backdropFilter:'blur(4px)',
        }}>{vrLabel}</button>

        {vrMode==='gyro' && (
          <button onClick={()=>window.dispatchEvent(new Event('vr-recalibrate'))} style={{
            fontFamily:'monospace', fontSize:9, letterSpacing:'0.12em',
            padding:'4px 10px',
            background:'rgba(255,160,50,0.06)',
            border:'1px solid rgba(255,160,50,0.22)',
            color:'rgba(255,175,70,0.75)',
            borderRadius:3, cursor:'pointer', textTransform:'uppercase',
          }}>RECALIBRATE</button>
        )}
      </div>

      {/* In-VR hint bar */}
      {vrMode!=='off' && (
        <div style={{
          position:'fixed', top:70, left:'50%', transform:'translateX(-50%)',
          zIndex:150, pointerEvents:'none',
          fontFamily:'monospace', fontSize:9, letterSpacing:'0.14em',
          color:'rgba(100,190,255,0.45)', textTransform:'uppercase',
        }}>
          {vrMode==='gyro' ? 'ROTATE DEVICE · HOLD TO WARP'
          :vrMode==='drag' ? 'DRAG TO LOOK · HOLD TO WARP'
          : 'HEADSET ACTIVE'}
        </div>
      )}
    </>
  );
}
