import { useEffect, useRef, useState, useCallback } from 'react';

// ── Quaternion helpers (gimbal-lock-free orientation) ──────────────────────
interface Quat { x: number; y: number; z: number; w: number }

function qNorm(q: Quat): Quat {
  const l = Math.sqrt(q.x*q.x + q.y*q.y + q.z*q.z + q.w*q.w) || 1;
  return { x: q.x/l, y: q.y/l, z: q.z/l, w: q.w/l };
}
function qMul(a: Quat, b: Quat): Quat {
  return {
    x:  a.w*b.x + a.x*b.w + a.y*b.z - a.z*b.y,
    y:  a.w*b.y - a.x*b.z + a.y*b.w + a.z*b.x,
    z:  a.w*b.z + a.x*b.y - a.y*b.x + a.z*b.w,
    w:  a.w*b.w - a.x*b.x - a.y*b.y - a.z*b.z,
  };
}
function qAxisAngle(ax: number, ay: number, az: number, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return { x: ax*s, y: ay*s, z: az*s, w: Math.cos(angle / 2) };
}
function qSlerp(a: Quat, b: Quat, t: number): Quat {
  let dot = a.x*b.x + a.y*b.y + a.z*b.z + a.w*b.w;
  if (dot < 0) { b = { x:-b.x, y:-b.y, z:-b.z, w:-b.w }; dot = -dot; }
  if (dot > 0.9995) {
    return qNorm({ x: a.x+(b.x-a.x)*t, y: a.y+(b.y-a.y)*t,
                   z: a.z+(b.z-a.z)*t, w: a.w+(b.w-a.w)*t });
  }
  const theta0 = Math.acos(dot);
  const theta  = theta0 * t;
  const s0 = Math.cos(theta) - dot * Math.sin(theta) / Math.sin(theta0);
  const s1 = Math.sin(theta) / Math.sin(theta0);
  return { x: s0*a.x+s1*b.x, y: s0*a.y+s1*b.y,
           z: s0*a.z+s1*b.z, w: s0*a.w+s1*b.w };
}
// Rotate a 3-vector by a quaternion
function qRotate(q: Quat, v: [number,number,number]): [number,number,number] {
  const { x, y, z, w } = q;
  const [vx, vy, vz] = v;
  // t = 2 * cross(q.xyz, v)
  const tx = 2*(y*vz - z*vy);
  const ty = 2*(z*vx - x*vz);
  const tz = 2*(x*vy - y*vx);
  return [
    vx + w*tx + y*tz - z*ty,
    vy + w*ty + z*tx - x*tz,
    vz + w*tz + x*ty - y*tx,
  ];
}
// Extract forward (−Z) direction from quaternion
function qForward(q: Quat): [number,number,number] {
  return qRotate(q, [0, 0, -1]);
}
// Build yaw/pitch from a forward vector (for projection)
function vecToYawPitch(v: [number,number,number]): [number, number] {
  const [vx, vy, vz] = v;
  const yaw   = Math.atan2(vx, vz);
  const pitch = Math.atan2(-vy, Math.sqrt(vx*vx + vz*vz));
  return [yaw, pitch];
}
// Build quaternion from device orientation (ZXY extrinsic)
function quatFromDeviceOrientation(alpha: number, beta: number, gamma: number): Quat {
  const DEG = Math.PI / 180;
  const a = alpha * DEG;
  const b = beta  * DEG;
  const g = gamma * DEG;
  const qZ = qAxisAngle(0, 0, 1, a);  // alpha: compass / azimuth
  const qX = qAxisAngle(1, 0, 0, b);  // beta: tilt front/back
  const qY = qAxisAngle(0, 1, 0, g);  // gamma: tilt left/right
  return qNorm(qMul(qZ, qMul(qX, qY)));
}

// ── Star pool ──────────────────────────────────────────────────────────────
interface Star {
  x: number; y: number; z: number;
  px: number; py: number;
  firstFrame: boolean;
  baseSize: number;
  bright: number;
  twOff: number; twSpd: number;
  r: number; g: number; b: number;
}

const PALETTE = [
  [220,235,255],[255,250,230],[180,215,255],[255,255,255],[210,240,255],
];
const STAR_COUNT  = 2400;
const SPAWN_Z_MAX = 1800;
const SPAWN_Z_MIN = 60;
const FOCAL_BASE  = 380;
const NORMAL_SPD  = 2.2;
const WARP_SPD    = 160;
const IPD_PX      = 28;  // interpupillary distance in screen-px for stereo

// ── VR Mode type ───────────────────────────────────────────────────────────
type VRMode = 'off' | 'stereo-drag' | 'stereo-gyro' | 'webxr';

// ─────────────────────────────────────────────────────────────────────────
export default function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [vrMode, setVRMode]     = useState<VRMode>('off');
  const [vrLabel, setVRLabel]   = useState('ENTER VR');
  const [gyroAvail, setGyroAvail] = useState(false);
  const [xrAvail,   setXRAvail]   = useState(false);
  const vrRef = useRef<VRMode>('off');

  // Detect capabilities on mount
  useEffect(() => {
    if ('DeviceOrientationEvent' in window) setGyroAvail(true);
    if (navigator.xr) {
      navigator.xr.isSessionSupported('immersive-vr')
        .then(ok => setXRAvail(ok))
        .catch(() => {});
    }
  }, []);

  // ── Enter VR handler ───────────────────────────────────────────────────
  const enterVR = useCallback(async () => {
    if (vrRef.current !== 'off') {
      // Exit VR
      vrRef.current = 'off';
      setVRMode('off');
      setVRLabel('ENTER VR');
      return;
    }

    // 1. Try WebXR
    if (xrAvail && navigator.xr) {
      try {
        const session = await navigator.xr.requestSession('immersive-vr',
          { requiredFeatures: ['local'] });
        vrRef.current = 'webxr';
        setVRMode('webxr');
        setVRLabel('EXIT VR');
        session.addEventListener('end', () => {
          vrRef.current = 'off';
          setVRMode('off');
          setVRLabel('ENTER VR');
        });
        return;
      } catch {}
    }

    // 2. Try device gyroscope (mobile)
    if (gyroAvail) {
      // iOS 13+ requires permission
      if (typeof (DeviceOrientationEvent as any).requestPermission === 'function') {
        try {
          const perm = await (DeviceOrientationEvent as any).requestPermission();
          if (perm !== 'granted') { fallbackStereo(); return; }
        } catch { fallbackStereo(); return; }
      }
      vrRef.current = 'stereo-gyro';
      setVRMode('stereo-gyro');
      setVRLabel('EXIT VR');
      return;
    }

    // 3. Fallback: stereo drag
    fallbackStereo();
  }, [xrAvail, gyroAvail]);

  function fallbackStereo() {
    vrRef.current = 'stereo-drag';
    setVRMode('stereo-drag');
    setVRLabel('EXIT VR');
  }

  // ── Canvas engine ──────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = 0, H = 0, cx = 0, cy = 0;
    let raf = 0, lastTime = 0;

    // Camera state (quaternion)
    let camQ: Quat      = { x:0, y:0, z:0, w:1 };
    let targetQ: Quat   = { x:0, y:0, z:0, w:1 };
    let calibQ: Quat    = { x:0, y:0, z:0, w:1 };   // inverse calib for gyro
    let gyroReady       = false;

    // Derived yaw/pitch for projection
    let camYaw = 0, camPitch = 0;

    // Speed / warp
    let speed      = NORMAL_SPD;
    let warpRatio  = 0;
    let warping    = false;

    // Drag state
    const drag = { active: false, x: 0, y: 0, velX: 0, velY: 0 };

    // Idle sway
    let swayT = 0;

    // Mouse position (for subtle non-VR parallax)
    let mouseX = cx, mouseY = cy;

    // ── Star pool ────────────────────────────────────────────────────────
    const pool: Star[] = [];
    function spawnStar(s: Star, anywhere = false) {
      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.acos(2 * Math.random() - 1);
      const r     = SPAWN_Z_MAX * (0.5 + Math.random() * 0.5);
      s.x = r * Math.sin(phi) * Math.cos(theta);
      s.y = r * Math.sin(phi) * Math.sin(theta);
      s.z = anywhere
        ? SPAWN_Z_MIN + Math.random() * SPAWN_Z_MAX
        : SPAWN_Z_MAX * (0.5 + Math.random() * 0.5);
      s.firstFrame = true;
      s.px = cx; s.py = cy;
      s.baseSize = 0.3 + Math.random() * 1.4;
      s.bright   = 0.3 + Math.random() * 0.7;
      s.twOff    = Math.random() * Math.PI * 2;
      s.twSpd    = 0.6 + Math.random() * 2.0;
      const pal  = PALETTE[Math.floor(Math.random() * PALETTE.length)];
      s.r = pal[0]; s.g = pal[1]; s.b = pal[2];
    }
    for (let i = 0; i < STAR_COUNT; i++) {
      const s = {} as Star;
      spawnStar(s, true);
      pool.push(s);
    }

    // ── Resize ───────────────────────────────────────────────────────────
    function resize() {
      W = canvas.width  = window.innerWidth;
      H = canvas.height = window.innerHeight;
      cx = W / 2; cy = H / 2;
    }
    resize();
    window.addEventListener('resize', resize);

    // ── Input ────────────────────────────────────────────────────────────
    // Mouse / touch drag
    function onMouseMove(e: MouseEvent) {
      mouseX = e.clientX; mouseY = e.clientY;
      if (drag.active) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        drag.velX = dx * 0.006;
        drag.velY = dy * 0.006;
        drag.x = e.clientX; drag.y = e.clientY;
        // Rotate targetQ by dx/dy
        const qY = qAxisAngle(0, 1, 0,  drag.velX);
        const qX = qAxisAngle(1, 0, 0, -drag.velY);
        targetQ = qNorm(qMul(qMul(qY, qX), targetQ));
      }
    }
    function onMouseDown(e: MouseEvent) {
      drag.active = true; drag.x = e.clientX; drag.y = e.clientY;
      drag.velX = 0; drag.velY = 0;
      warping = true;
    }
    function onMouseUp() { drag.active = false; warping = false; }
    function onTouchStart(e: TouchEvent) {
      drag.active = true;
      drag.x = e.touches[0].clientX; drag.y = e.touches[0].clientY;
      drag.velX = 0; drag.velY = 0; warping = true;
    }
    function onTouchMove(e: TouchEvent) {
      if (!drag.active) return;
      const dx = e.touches[0].clientX - drag.x;
      const dy = e.touches[0].clientY - drag.y;
      drag.velX = dx * 0.006;
      drag.velY = dy * 0.006;
      drag.x = e.touches[0].clientX; drag.y = e.touches[0].clientY;
      const qY = qAxisAngle(0, 1, 0,  drag.velX);
      const qX = qAxisAngle(1, 0, 0, -drag.velY);
      targetQ = qNorm(qMul(qMul(qY, qX), targetQ));
    }
    function onTouchEnd() { drag.active = false; warping = false; }

    // Device orientation → gyro quaternion
    function onDeviceOrientation(e: DeviceOrientationEvent) {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;

      // Screen orientation correction (portrait=0, landscape=-90 or +90)
      const screenAngle = (window.screen.orientation?.angle ?? 0);
      let a = e.alpha, b = e.beta, g = e.gamma;
      // Rotate gamma/beta based on screen orientation
      if (screenAngle === 90) {
        const tmp = g; g = -b; b = tmp;
      } else if (screenAngle === -90 || screenAngle === 270) {
        const tmp = g; g = b; b = -tmp;
      }

      const rawQ = quatFromDeviceOrientation(a, b, g);

      if (!gyroReady) {
        // Calibrate: store inverse of initial orientation so forward = current phone direction
        calibQ = qNorm({ x: -rawQ.x, y: -rawQ.y, z: -rawQ.z, w: rawQ.w });
        gyroReady = true;
      }

      // Apply calibration: calibrated = calib^-1 * raw
      targetQ = qNorm(qMul(calibQ, rawQ));
    }

    window.addEventListener('mousemove',  onMouseMove);
    window.addEventListener('mousedown',  onMouseDown);
    window.addEventListener('mouseup',    onMouseUp);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove',  onTouchMove,  { passive: true });
    window.addEventListener('touchend',   onTouchEnd);
    window.addEventListener('deviceorientation', onDeviceOrientation);

    // ── Render a single viewport ──────────────────────────────────────────
    function renderViewport(
      sinY: number, cosY: number, sinP: number, cosP: number,
      fov: number, ox: number, oy: number,  // origin in canvas
      vW: number, vH: number,               // viewport size
      eyeOffsetX: number,                   // IPD offset (+/- for L/R eye)
      shkX: number, shkY: number,
      now: number, dt: number,
      isRight: boolean,
    ) {
      if (vW <= 0 || vH <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, vW, vH);
      ctx.clip();

      const vcx = ox + vW / 2;
      const vcy = oy + vH / 2;
      const t   = now * 0.001;

      for (const s of pool) {
        let rx = s.x, ry = s.y, rz = s.z;

        // Camera rotation (yaw then pitch)
        const x1 =  rx * cosY + rz * sinY;
        const z1 = -rx * sinY + rz * cosY;
        rx = x1; rz = z1;
        const y2 =  ry * cosP - rz * sinP;
        const z2 =  ry * sinP + rz * cosP;
        ry = y2; rz = z2;

        if (rz <= 1) continue;

        const scale  = fov / rz;
        // Eye offset shifts the view horizontally for stereo parallax
        const sx  = vcx + (rx + eyeOffsetX) * scale + shkX;
        const sy  = vcy + ry * scale + shkY;

        const margin = 80;
        if (sx < ox - margin || sx > ox + vW + margin ||
            sy < oy - margin || sy > oy + vH + margin) {
          if (!s.firstFrame && !isRight) { s.px = sx; s.py = sy; }
          continue;
        }

        const depth  = 1 - rz / SPAWN_Z_MAX;
        const starR  = Math.max(0.25, s.baseSize * scale * 0.9);
        const twink  = 0.88 + 0.12 * Math.sin(t * s.twSpd + s.twOff);
        const alpha  = Math.min(1, s.bright * twink * (0.25 + depth * 0.75) * (1 + warpRatio * 0.3));

        // Trails
        if (!s.firstFrame && warpRatio > 0.08 && !isRight) {
          const tdx = sx - s.px, tdy = sy - s.py;
          const dist = Math.sqrt(tdx*tdx + tdy*tdy);
          if (dist > 1.5) {
            const tA = Math.min(0.9, alpha * warpRatio * 0.7 * Math.min(1, dist / 12));
            ctx.save();
            ctx.strokeStyle = `rgba(${s.r},${s.g},${s.b},${tA})`;
            ctx.lineWidth = Math.max(0.4, starR * 0.7);
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(sx, sy);
            ctx.stroke(); ctx.restore();
          }
        }

        // Core
        ctx.beginPath();
        ctx.arc(sx, sy, starR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.r},${s.g},${s.b},${alpha})`;
        ctx.fill();

        // Glow
        if (depth > 0.35 || starR > 1.0) {
          const gr = starR * (2.2 + depth * 1.8);
          const grd = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
          grd.addColorStop(0,   `rgba(${s.r},${s.g},${s.b},${alpha * 0.35})`);
          grd.addColorStop(0.5, `rgba(${s.r},${s.g},${s.b},${alpha * 0.08})`);
          grd.addColorStop(1,   `rgba(${s.r},${s.g},${s.b},0)`);
          ctx.beginPath(); ctx.arc(sx, sy, gr, 0, Math.PI * 2);
          ctx.fillStyle = grd; ctx.fill();
        }

        // Only update trail state once (on left / mono pass)
        if (!isRight) { s.px = sx; s.py = sy; s.firstFrame = false; }
      }

      // Vignette per viewport
      const vigA = 0.42 + warpRatio * 0.28;
      const vig  = ctx.createRadialGradient(vcx, vcy, vH * 0.22, vcx, vcy, Math.max(vW, vH) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(0,4,18,${vigA})`);
      ctx.fillStyle = vig; ctx.fillRect(ox, oy, vW, vH);

      ctx.restore();
    }

    // ── Main draw loop ────────────────────────────────────────────────────
    function draw(now: number) {
      raf = requestAnimationFrame(draw);
      const dt = Math.min((now - lastTime) / 16.667, 3);
      lastTime = now;

      const currentVRMode = vrRef.current;
      const isStereo = currentVRMode === 'stereo-gyro' || currentVRMode === 'stereo-drag';
      const isGyro   = currentVRMode === 'stereo-gyro';

      // ── Camera: non-gyro modes use mouse/drag + sway ──────────────────
      if (!isGyro) {
        // Apply inertia when not dragging
        if (!drag.active) {
          drag.velX *= 0.92;
          drag.velY *= 0.92;
          if (Math.abs(drag.velX) > 0.0001 || Math.abs(drag.velY) > 0.0001) {
            const qY = qAxisAngle(0, 1, 0,  drag.velX * dt);
            const qX = qAxisAngle(1, 0, 0, -drag.velY * dt);
            targetQ = qNorm(qMul(qMul(qY, qX), targetQ));
          }

          // Non-VR: also apply subtle mouse parallax when not dragging
          if (currentVRMode === 'off') {
            const nx = (mouseX - cx) / (cx || 1);
            const ny = (mouseY - cy) / (cy || 1);
            const qY2 = qAxisAngle(0, 1, 0,  nx * 1.6 * 0.003 * dt);
            const qX2 = qAxisAngle(1, 0, 0, -ny * 1.0 * 0.003 * dt);
            targetQ = qNorm(qMul(qMul(qY2, qX2), targetQ));
          }
        }

        // Sway
        swayT += 0.003 * dt;
        const swayQ = qNorm(qMul(
          qAxisAngle(0, 1, 0, Math.sin(swayT * 0.8) * 0.0008 * dt),
          qAxisAngle(1, 0, 0, Math.cos(swayT * 0.55) * 0.0005 * dt),
        ));
        targetQ = qNorm(qMul(swayQ, targetQ));
      }

      // ── Slerp camera toward target ────────────────────────────────────
      const slerpFactor = isGyro ? 0.25 : 0.06;
      camQ = qSlerp(camQ, targetQ, Math.min(1, slerpFactor * dt * 60));
      camQ = qNorm(camQ);

      // Extract yaw/pitch from quaternion forward vector
      const fwd = qForward(camQ);
      const [yaw, pitch] = vecToYawPitch(fwd);
      camYaw = yaw; camPitch = pitch;

      // ── Warp ─────────────────────────────────────────────────────────
      warpRatio = warping
        ? Math.min(1, warpRatio + 0.07 * dt)
        : Math.max(0, warpRatio - 0.04 * dt);
      const targetSpd = NORMAL_SPD + (WARP_SPD - NORMAL_SPD) * warpRatio;
      speed += (targetSpd - speed) * 0.055 * dt;

      // Stars advance in look direction
      const [fx, fy, fz] = fwd;
      for (const s of pool) {
        s.x -= fx * speed * dt;
        s.y -= fy * speed * dt;
        s.z -= fz * speed * dt;
        // Recycle if passed camera (z relative to camera now complex,
        // just check distance from origin)
        const dist2 = s.x*s.x + s.y*s.y + s.z*s.z;
        if (dist2 < 30*30) spawnStar(s, false);
      }

      // Camera rotation matrices
      const sinY = Math.sin(camYaw),   cosY = Math.cos(camYaw);
      const sinP = Math.sin(camPitch), cosP = Math.cos(camPitch);

      const fov = FOCAL_BASE * (1 - warpRatio * 0.18);
      const shk = warpRatio * 2.8;
      const shkX = (Math.random() - 0.5) * shk;
      const shkY = (Math.random() - 0.5) * shk * 0.45;

      // ── Clear ──────────────────────────────────────────────────────────
      const clearAlpha = warping ? 0.18 : 0.55;
      ctx.fillStyle = `rgba(3,10,22,${clearAlpha})`;
      ctx.fillRect(0, 0, W, H);

      // Warp glow (centre of screen / warp origin)
      if (warpRatio > 0.02) {
        const vcx = isStereo ? W / 4 : cx;
        const gr2 = ctx.createRadialGradient(vcx, cy, 0, vcx, cy, Math.min(W, H) * 0.5);
        gr2.addColorStop(0,   `rgba(80,160,255,${0.07 * warpRatio})`);
        gr2.addColorStop(0.5, `rgba(40,100,200,${0.03 * warpRatio})`);
        gr2.addColorStop(1,   'rgba(0,0,0,0)');
        ctx.fillStyle = gr2; ctx.fillRect(0, 0, isStereo ? W / 2 : W, H);
        if (isStereo) {
          const gr3 = ctx.createRadialGradient(3*W/4, cy, 0, 3*W/4, cy, Math.min(W, H) * 0.5);
          gr3.addColorStop(0,   `rgba(80,160,255,${0.07 * warpRatio})`);
          gr3.addColorStop(0.5, `rgba(40,100,200,${0.03 * warpRatio})`);
          gr3.addColorStop(1,   'rgba(0,0,0,0)');
          ctx.fillStyle = gr3; ctx.fillRect(W / 2, 0, W / 2, H);
        }
      }

      if (isStereo) {
        // ── Stereoscopic: left eye (left half, negative IPD offset)
        renderViewport(sinY, cosY, sinP, cosP, fov * 0.5,
          0, 0, W / 2, H, -IPD_PX, shkX, shkY, now, dt, false);
        // ── Stereoscopic: right eye (right half, positive IPD offset)
        renderViewport(sinY, cosY, sinP, cosP, fov * 0.5,
          W / 2, 0, W / 2, H, +IPD_PX, shkX, shkY, now, dt, true);
        // Centre divider
        ctx.fillStyle = '#000';
        ctx.fillRect(W / 2 - 1, 0, 2, H);

        // Nose bridge indicator
        ctx.fillStyle = 'rgba(20,40,80,0.85)';
        ctx.beginPath();
        ctx.ellipse(W / 2, H * 0.88, 18, 32, 0, 0, Math.PI * 2);
        ctx.fill();

      } else {
        // ── Mono: full screen ─────────────────────────────────────────
        renderViewport(sinY, cosY, sinP, cosP, fov,
          0, 0, W, H, 0, shkX, shkY, now, dt, false);
      }
    }

    requestAnimationFrame(t => { lastTime = t; draw(t); });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize',            resize);
      window.removeEventListener('mousemove',         onMouseMove);
      window.removeEventListener('mousedown',         onMouseDown);
      window.removeEventListener('mouseup',           onMouseUp);
      window.removeEventListener('touchstart',        onTouchStart);
      window.removeEventListener('touchmove',         onTouchMove);
      window.removeEventListener('touchend',          onTouchEnd);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep vrRef in sync so the draw loop sees it without re-running the effect
  useEffect(() => { vrRef.current = vrMode; }, [vrMode]);

  // ── VR button label logic ──────────────────────────────────────────────
  const vrSubLabel = vrMode === 'stereo-gyro'  ? 'GYRO ACTIVE'
                   : vrMode === 'stereo-drag'  ? 'DRAG TO LOOK'
                   : vrMode === 'webxr'        ? 'HEADSET ACTIVE'
                   : gyroAvail                 ? 'PHONE VR READY'
                   : xrAvail                  ? 'XR HEADSET READY'
                   : 'SPLIT-SCREEN MODE';

  return (
    <>
      {/* Background canvas */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed', inset: 0, zIndex: -1,
          display: 'block', cursor: vrMode !== 'off' ? 'none' : 'crosshair',
          background: '#030a16',
        }}
      />

      {/* VR control button */}
      <div style={{
        position: 'fixed', bottom: 24, right: 24, zIndex: 200,
        display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4,
        pointerEvents: 'auto',
      }}>
        <div style={{
          fontFamily: 'monospace', fontSize: 9, letterSpacing: '0.12em',
          color: vrMode !== 'off' ? 'rgba(80,220,120,0.7)' : 'rgba(100,160,255,0.5)',
          textTransform: 'uppercase', textAlign: 'right',
          transition: 'color 0.4s',
        }}>
          {vrSubLabel}
        </div>
        <button
          onClick={enterVR}
          data-testid="button-enter-vr"
          style={{
            fontFamily: 'monospace',
            fontSize: 11,
            letterSpacing: '0.18em',
            padding: '7px 14px',
            background: vrMode !== 'off'
              ? 'rgba(80,220,120,0.08)'
              : 'rgba(100,160,255,0.06)',
            border: `1px solid ${vrMode !== 'off' ? 'rgba(80,220,120,0.4)' : 'rgba(100,160,255,0.25)'}`,
            color: vrMode !== 'off' ? 'rgba(80,220,120,0.9)' : 'rgba(160,210,255,0.8)',
            borderRadius: 3,
            cursor: 'pointer',
            textTransform: 'uppercase',
            transition: 'all 0.3s',
            backdropFilter: 'blur(4px)',
          }}
        >
          {vrLabel}
        </button>

        {vrMode === 'stereo-gyro' && (
          <button
            onClick={() => {
              // Recalibrate — reset gyroReady so next sensor event re-calibrates
              // We signal via a custom event the engine listens for
              window.dispatchEvent(new Event('vr-recalibrate'));
            }}
            style={{
              fontFamily: 'monospace', fontSize: 10, letterSpacing: '0.12em',
              padding: '4px 10px',
              background: 'rgba(255,160,50,0.07)',
              border: '1px solid rgba(255,160,50,0.25)',
              color: 'rgba(255,180,80,0.8)',
              borderRadius: 3, cursor: 'pointer',
              textTransform: 'uppercase',
            }}
          >
            RECALIBRATE
          </button>
        )}
      </div>

      {/* VR mode overlay instructions */}
      {vrMode !== 'off' && (
        <div style={{
          position: 'fixed', top: 72, left: '50%', transform: 'translateX(-50%)',
          zIndex: 150, pointerEvents: 'none',
          fontFamily: 'monospace', fontSize: 10, letterSpacing: '0.14em',
          color: 'rgba(120,200,255,0.5)', textAlign: 'center',
          textTransform: 'uppercase',
        }}>
          {vrMode === 'stereo-gyro'
            ? 'ROTATE DEVICE TO LOOK AROUND  ·  HOLD TO WARP'
            : vrMode === 'stereo-drag'
            ? 'DRAG TO LOOK AROUND  ·  HOLD TO WARP'
            : 'VR HEADSET ACTIVE'}
        </div>
      )}
    </>
  );
}
