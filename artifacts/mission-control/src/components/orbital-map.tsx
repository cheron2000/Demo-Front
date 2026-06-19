import { motion } from "framer-motion";

export default function OrbitalMap() {
  const satellites = [
    { id: "SAT-01", angle: 0, dist: 120, status: "Online", lat: "42ms" },
    { id: "SAT-02", angle: 60, dist: 150, status: "Online", lat: "28ms" },
    { id: "SAT-03", angle: 120, dist: 100, status: "Warning", lat: "156ms" },
    { id: "SAT-04", angle: 180, dist: 180, status: "Online", lat: "35ms" },
    { id: "SAT-05", angle: 240, dist: 130, status: "Online", lat: "45ms" },
    { id: "SAT-06", angle: 300, dist: 160, status: "Online", lat: "31ms" },
  ];

  return (
    <div className="w-full h-full relative bg-[#050B14] flex items-center justify-center">
      {/* Grid overlay */}
      <div 
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }}
      />
      
      {/* Earth */}
      <div className="relative z-10 w-16 h-16 rounded-full bg-primary/20 border border-primary flex items-center justify-center shadow-[0_0_30px_hsl(var(--primary)_/_0.3)]">
        <div className="w-12 h-12 rounded-full bg-primary/40 animate-pulse" />
        <span className="absolute -bottom-6 font-mono text-[10px] text-primary tracking-widest">EARTH</span>
      </div>

      {/* Orbit Rings */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[240px] h-[240px] rounded-full border border-primary/10" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full border border-primary/10" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] rounded-full border border-primary/10" />

      {/* Satellites */}
      <div className="absolute top-1/2 left-1/2 w-full h-full pointer-events-none origin-center animate-[spin_60s_linear_infinite]">
        {satellites.map((sat, i) => {
          const rad = (sat.angle * Math.PI) / 180;
          const x = Math.cos(rad) * sat.dist;
          const y = Math.sin(rad) * sat.dist;
          const isWarning = sat.status === "Warning";
          const colorClass = isWarning ? "bg-accent" : "bg-primary";
          const strokeColor = isWarning ? "hsl(var(--accent))" : "hsl(var(--primary))";

          return (
            <div key={sat.id} className="absolute inset-0 pointer-events-auto origin-center" style={{ transform: `rotate(${sat.angle}deg)` }}>
              {/* Connection Line */}
              <svg className="absolute top-1/2 left-1/2 w-[200px] h-4 -translate-y-1/2 overflow-visible" style={{ zIndex: 0 }}>
                <line 
                  x1="0" y1="0" x2={sat.dist} y2="0" 
                  stroke={strokeColor} 
                  strokeWidth="1" 
                  strokeDasharray="4 4" 
                  className="opacity-30" 
                />
                <circle r="2" fill={strokeColor}>
                  <animate attributeName="cx" values={`0;${sat.dist}`} dur={`${2 + i % 2}s`} repeatCount="indefinite" />
                </circle>
              </svg>
              
              {/* Satellite Node */}
              <div 
                className={`absolute w-3 h-3 rounded-full ${colorClass} shadow-[0_0_10px_currentColor] cursor-help group`}
                style={{ 
                  left: `calc(50% + ${sat.dist}px)`, 
                  top: '50%', 
                  transform: 'translate(-50%, -50%)',
                  animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite'
                }}
              >
                {/* Tooltip (counter-rotate to stay upright) */}
                <div 
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-black/90 border border-border rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 font-mono text-[10px]"
                  style={{ transform: `translateX(-50%) rotate(-${sat.angle}deg)` }}
                >
                  <div className="text-white font-bold border-b border-border/50 pb-1 mb-1">{sat.id}</div>
                  <div className={isWarning ? "text-accent" : "text-green-400"}>Status: {sat.status}</div>
                  <div className="text-muted-foreground">Latency: {sat.lat}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
