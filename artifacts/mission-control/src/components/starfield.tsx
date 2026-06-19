import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  brightness: number;
  color: string;
}

export default function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animFrameId: number;
    let stars: Star[] = [];

    const COLORS = ['#ffffff', '#8be9fd', '#cdd6f4', '#a6e3a1', '#89dceb'];

    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function initStars() {
      if (!canvas) return;
      stars = [];
      const count = Math.floor((canvas.width * canvas.height) / 1200);
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          z: Math.random(),
          size: Math.random() * 1.8 + 0.2,
          brightness: Math.random() * 0.7 + 0.3,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
        });
      }
    }

    let offsetX = 0;
    let offsetY = 0;

    function draw() {
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      offsetX += 0.008;
      offsetY += 0.004;

      for (const star of stars) {
        const x = ((star.x + offsetX * star.z * 15) % canvas.width + canvas.width) % canvas.width;
        const y = ((star.y + offsetY * star.z * 8) % canvas.height + canvas.height) % canvas.height;

        const twinkle = star.brightness + Math.sin(Date.now() * 0.001 * star.z + star.x) * 0.15;
        const alpha = Math.max(0.1, Math.min(1, twinkle));

        ctx.beginPath();
        ctx.arc(x, y, star.size * star.z, 0, Math.PI * 2);
        ctx.fillStyle = star.color;
        ctx.globalAlpha = alpha;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      animFrameId = requestAnimationFrame(draw);
    }

    resize();
    initStars();
    draw();

    const onResize = () => {
      resize();
      initStars();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: -1, background: 'linear-gradient(160deg, #030a16 0%, #010408 60%, #040b1a 100%)' }}>
      <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />
    </div>
  );
}
