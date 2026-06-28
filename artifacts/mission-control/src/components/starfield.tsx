import { useEffect, useRef } from 'react';

export default function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // ── Config ─────────────────────────────────────────────────────────────
    const STAR_COUNT   = 2400;
    const FOCAL        = 380;
    const SPAWN_Z_MAX  = 1800;
    const SPAWN_Z_MIN  = 60;
    const NORMAL_SPEED = 2.2;
    const WARP_SPEED   = 160;
    const WARP_ACCEL   = 0.07;
    const WARP_DECEL   = 0.04;
    const MOUSE_EASE   = 0.035;
    const SWAY_AMP     = 0.22;

    let W = 0, H = 0, cx = 0, cy = 0;
    let mouseX = 0, mouseY = 0;
    let camYaw = 0, camPitch = 0;
    let targetYaw = 0, targetPitch = 0;
    let swayT = 0;
    let speed = NORMAL_SPEED;
    let warpRatio = 0;
    let warping = false;
    let raf = 0;
    let lastTime = 0;

    // ── Star pool ──────────────────────────────────────────────────────────
    interface Star {
      x: number; y: number; z: number;
      px: number; py: number;    // previous screen pos (for trails)
      firstFrame: boolean;       // skip trail on first projection
      baseSize: number;
      bright: number;
      twinkleOff: number;
      twinkleSpd: number;
      r: number; g: number; b: number; // color channels
    }

    const PALETTE = [
      [220, 235, 255],   // cool blue-white
      [255, 250, 230],   // warm pale yellow
      [180, 215, 255],   // sky blue
      [255, 255, 255],   // pure white
      [210, 240, 255],   // icy white
    ];

    const pool: Star[] = [];

    function spawnStar(s: Star, anywhere = false) {
      // Spread across full sphere so no edges/bands
      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.acos(2 * Math.random() - 1);
      const r     = SPAWN_Z_MAX * 0.6 + Math.random() * SPAWN_Z_MAX * 0.4;

      s.x = r * Math.sin(phi) * Math.cos(theta);
      s.y = r * Math.sin(phi) * Math.sin(theta);
      s.z = anywhere
        ? SPAWN_Z_MIN + Math.random() * SPAWN_Z_MAX
        : SPAWN_Z_MAX * (0.5 + Math.random() * 0.5);

      s.firstFrame = true;
      s.px = cx;
      s.py = cy;
      s.baseSize    = 0.3 + Math.random() * 1.4;   // tiny stars
      s.bright      = 0.3 + Math.random() * 0.7;
      s.twinkleOff  = Math.random() * Math.PI * 2;
      s.twinkleSpd  = 0.6 + Math.random() * 2.0;
      const pal     = PALETTE[Math.floor(Math.random() * PALETTE.length)];
      s.r = pal[0]; s.g = pal[1]; s.b = pal[2];
    }

    for (let i = 0; i < STAR_COUNT; i++) {
      const s = {} as Star;
      spawnStar(s, true); // scatter throughout depth on init
      pool.push(s);
    }

    // ── Resize ─────────────────────────────────────────────────────────────
    function resize() {
      W = canvas.width  = window.innerWidth;
      H = canvas.height = window.innerHeight;
      cx = W / 2; cy = H / 2;
    }
    resize();
    window.addEventListener('resize', resize);

    // ── Input ──────────────────────────────────────────────────────────────
    function onMove(x: number, y: number) { mouseX = x; mouseY = y; }
    function onDown() { warping = true; }
    function onUp()   { warping = false; }

    const onMM = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const onTM = (e: TouchEvent) => onMove(e.touches[0].clientX, e.touches[0].clientY);
    const onTS = (e: TouchEvent) => { onMove(e.touches[0].clientX, e.touches[0].clientY); onDown(); };

    window.addEventListener('mousemove',  onMM);
    window.addEventListener('mousedown',  onDown);
    window.addEventListener('mouseup',    onUp);
    window.addEventListener('touchmove',  onTM,  { passive: true });
    window.addEventListener('touchstart', onTS,  { passive: true });
    window.addEventListener('touchend',   onUp);

    // ── Draw loop ──────────────────────────────────────────────────────────
    function draw(now: number) {
      raf = requestAnimationFrame(draw);
      const dt = Math.min((now - lastTime) / 16.667, 3);
      lastTime = now;

      // Warp
      warpRatio = warping
        ? Math.min(1, warpRatio + WARP_ACCEL * dt)
        : Math.max(0, warpRatio - WARP_DECEL * dt);
      const targetSpd = NORMAL_SPEED + (WARP_SPEED - NORMAL_SPEED) * warpRatio;
      speed += (targetSpd - speed) * 0.055 * dt;

      // Camera look-around from mouse
      const nx = (mouseX - cx) / (cx || 1);
      const ny = (mouseY - cy) / (cy || 1);
      targetYaw   = nx * 1.6;
      targetPitch = ny * 1.0;
      camYaw   += (targetYaw   - camYaw)   * MOUSE_EASE * dt;
      camPitch += (targetPitch - camPitch) * MOUSE_EASE * dt;

      // Idle sway
      swayT += 0.003 * dt;
      const sy = Math.sin(swayT * 0.8) * SWAY_AMP;
      const sp = Math.cos(swayT * 0.55) * SWAY_AMP * 0.5;
      const totalYaw   = camYaw   + sy;
      const totalPitch = camPitch + sp;

      const sinY = Math.sin(totalYaw),   cosY = Math.cos(totalYaw);
      const sinP = Math.sin(totalPitch), cosP = Math.cos(totalPitch);

      // FOV narrows slightly during warp (stars stream outward more)
      const fov = FOCAL * (1 - warpRatio * 0.18);

      // Shake
      const shk = warpRatio * 2.8;
      const shkX = (Math.random() - 0.5) * shk;
      const shkY = (Math.random() - 0.5) * shk * 0.45;

      // Clear — trail persistence controlled by alpha
      // Warp: more persistence (lower alpha) for long trails
      const clearAlpha = warping ? 0.18 : 0.55;
      ctx.fillStyle = `rgba(3,10,22,${clearAlpha})`;
      ctx.fillRect(0, 0, W, H);

      // Radial centre glow during warp
      if (warpRatio > 0.02) {
        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.5);
        gr.addColorStop(0,   `rgba(80,160,255,${0.07 * warpRatio})`);
        gr.addColorStop(0.5, `rgba(40,100,200,${0.03 * warpRatio})`);
        gr.addColorStop(1,   'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, W, H);
      }

      const t = now * 0.001;

      for (const s of pool) {
        // Advance star toward camera
        s.z -= speed * dt;
        if (s.z <= 1) { spawnStar(s, false); continue; }

        // Camera rotation — yaw then pitch
        let rx = s.x, ry = s.y, rz = s.z;
        const x1 =  rx * cosY + rz * sinY;
        const z1 = -rx * sinY + rz * cosY;
        rx = x1; rz = z1;
        const y2 =  ry * cosP - rz * sinP;
        const z2 =  ry * sinP + rz * cosP;
        ry = y2; rz = z2;

        if (rz <= 1) continue;

        // Perspective project
        const scale  = fov / rz;
        const sx     = cx + rx * scale + shkX;
        const sy2    = cy + ry * scale + shkY;

        // Cull
        const margin = 80;
        if (sx < -margin || sx > W + margin || sy2 < -margin || sy2 > H + margin) {
          if (!s.firstFrame) { s.px = sx; s.py = sy2; }
          continue;
        }

        // Depth fraction 0 (far) → 1 (close)
        const depth = 1 - rz / SPAWN_Z_MAX;
        // Star apparent size: tiny when far, grows as it approaches
        const starR  = Math.max(0.25, s.baseSize * scale * 0.9);
        const twink  = 0.88 + 0.12 * Math.sin(t * s.twinkleSpd + s.twinkleOff);
        const alpha  = Math.min(1, s.bright * twink * (0.25 + depth * 0.75) * (1 + warpRatio * 0.3));

        // Trail (only meaningful when warp ratio is significant and star has moved)
        if (!s.firstFrame && warpRatio > 0.08) {
          const dx   = sx - s.px;
          const dy   = sy2 - s.py;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 1.5) {
            const tAlpha = Math.min(0.9, alpha * warpRatio * 0.7 * Math.min(1, dist / 12));
            ctx.save();
            ctx.strokeStyle = `rgba(${s.r},${s.g},${s.b},${tAlpha})`;
            ctx.lineWidth   = Math.max(0.4, starR * 0.7);
            ctx.lineCap     = 'round';
            ctx.beginPath();
            ctx.moveTo(s.px, s.py);
            ctx.lineTo(sx, sy2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Star core
        ctx.beginPath();
        ctx.arc(sx, sy2, starR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.r},${s.g},${s.b},${alpha})`;
        ctx.fill();

        // Soft glow — only for nearby / bright stars; kept subtle
        if (depth > 0.35 || starR > 1.0) {
          const glowR = starR * (2.2 + depth * 1.8);
          const grd   = ctx.createRadialGradient(sx, sy2, 0, sx, sy2, glowR);
          grd.addColorStop(0,   `rgba(${s.r},${s.g},${s.b},${alpha * 0.35})`);
          grd.addColorStop(0.5, `rgba(${s.r},${s.g},${s.b},${alpha * 0.08})`);
          grd.addColorStop(1,   `rgba(${s.r},${s.g},${s.b},0)`);
          ctx.beginPath();
          ctx.arc(sx, sy2, glowR, 0, Math.PI * 2);
          ctx.fillStyle = grd;
          ctx.fill();
        }

        s.px = sx;
        s.py = sy2;
        s.firstFrame = false;
      }

      // Vignette — deeper during warp
      const vigA = 0.42 + warpRatio * 0.28;
      const vig  = ctx.createRadialGradient(cx, cy, H * 0.22, cx, cy, Math.max(W, H) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(0,4,18,${vigA})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    }

    requestAnimationFrame(t => { lastTime = t; draw(t); });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize',     resize);
      window.removeEventListener('mousemove',  onMM);
      window.removeEventListener('mousedown',  onDown);
      window.removeEventListener('mouseup',    onUp);
      window.removeEventListener('touchmove',  onTM);
      window.removeEventListener('touchstart', onTS);
      window.removeEventListener('touchend',   onUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -1,
        display: 'block',
        cursor: 'crosshair',
        background: '#030a16',
      }}
    />
  );
}
