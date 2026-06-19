import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect } from "react";
import OrbitalMap from "@/components/orbital-map";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { Link } from "wouter";

export default function Telemetry() {
  const [connecting, setConnecting] = useState(true);
  const [data, setData] = useState(Array.from({ length: 20 }, (_, i) => ({ time: i, value: 95 })));
  
  const [fuel, setFuel] = useState(82.4);
  const [power, setPower] = useState(94.1);
  const [signal, setSignal] = useState(98.7);
  const [temp, setTemp] = useState(-127.3);
  
  const [consoleOutput, setConsoleOutput] = useState<string[]>([]);
  
  // Initial connection sequence
  useEffect(() => {
    const t1 = setTimeout(() => setConnecting(false), 1500);
    return () => clearTimeout(t1);
  }, []);

  // Fluctuation effect
  useEffect(() => {
    if (connecting) return;
    const interval = setInterval(() => {
      setFuel(prev => Number((prev + (Math.random() * 0.2 - 0.1)).toFixed(1)));
      setPower(prev => Math.min(100, Number((prev + (Math.random() * 0.4 - 0.2)).toFixed(1))));
      setSignal(prev => Math.min(100, Number((prev + (Math.random() * 0.6 - 0.3)).toFixed(1))));
      setTemp(prev => Number((prev + (Math.random() * 0.4 - 0.2)).toFixed(1)));
      
      setData(prev => {
        const newData = [...prev.slice(1), { time: prev[prev.length - 1].time + 1, value: 90 + Math.random() * 10 }];
        return newData;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, [connecting]);

  const handleCommand = (cmd: string) => {
    let output = [
      `> ${cmd}`,
      `Establishing connection...`
    ];
    setConsoleOutput(output);
    
    setTimeout(() => {
      if (cmd === "PING SATELLITE") {
        setConsoleOutput([...output, `Response received`, `Latency: ${Math.floor(Math.random() * 60 + 20)}ms / Status: Nominal`]);
      } else if (cmd === "REFRESH SYSTEMS") {
        setConsoleOutput([...output, `Flushing cache...`, `Systems synchronized.`]);
      } else {
        setConsoleOutput([...output, `Scanning sector...`, `No anomalies detected.`]);
      }
      
      setTimeout(() => setConsoleOutput([]), 5000);
    }, 800);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full min-h-screen px-6 py-12 md:px-12 lg:px-24 flex flex-col"
    >
      {/* Header */}
      <header className="mb-12 h-16 flex items-end">
        <AnimatePresence mode="wait">
          {connecting ? (
            <motion.div 
              key="connecting"
              exit={{ opacity: 0 }}
              className="font-mono text-xl tracking-widest text-primary animate-pulse"
            >
              CONNECTING...
            </motion.div>
          ) : (
            <motion.div 
              key="active"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex justify-between w-full items-end"
            >
              <div className="flex items-center gap-4">
                <div className="w-3 h-3 bg-green-500 rounded-full shadow-[0_0_10px_rgba(34,197,94,0.8)]" />
                <h1 className="font-mono text-xl tracking-widest text-foreground">TELEMETRY STREAM ACTIVE</h1>
              </div>
              <div className="font-mono text-sm text-primary text-right hidden sm:block">
                OPERATIONAL STATUS: 99.7%
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {!connecting && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="flex-1 flex flex-col gap-6"
        >
          {/* Map Section */}
          <div className="w-full h-[400px] glass-panel relative overflow-hidden rounded-md border border-border">
            <OrbitalMap />
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "FUEL", value: fuel, unit: "%", color: "text-amber-400", bar: "bg-amber-400" },
              { label: "POWER", value: power, unit: "%", color: "text-primary", bar: "bg-primary" },
              { label: "SIGNAL", value: signal, unit: "%", color: "text-green-400", bar: "bg-green-400" },
              { label: "TEMPERATURE", value: temp, unit: "°C", color: "text-blue-200", bar: "bg-blue-200" },
            ].map((metric, i) => (
              <div key={i} className="glass-panel p-6 flex flex-col gap-4 border border-border/50">
                <span className="font-mono text-xs text-muted-foreground">{metric.label}</span>
                <div className={`text-3xl font-mono ${metric.color}`}>
                  {metric.value.toFixed(1)}<span className="text-sm opacity-50">{metric.unit}</span>
                </div>
                <div className="w-full h-1 bg-background/50 rounded-full overflow-hidden">
                  <div 
                    className={`h-full ${metric.bar} transition-all duration-1000 ease-in-out`}
                    style={{ width: metric.label === "TEMPERATURE" ? '50%' : `${metric.value}%` }} 
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2">
            {/* Chart */}
            <div className="lg:col-span-2 glass-panel p-6 border border-border/50 h-[300px] flex flex-col">
              <span className="font-mono text-xs text-muted-foreground mb-4">SIGNAL STRENGTH (LIVE)</span>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="time" hide />
                    <YAxis domain={[80, 105]} hide />
                    <Line 
                      type="monotone" 
                      dataKey="value" 
                      stroke="hsl(var(--primary))" 
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false} // Disable recharts anim to handle our own manual smooth updates better visually
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Command Center */}
            <div className="glass-panel p-6 border border-border/50 flex flex-col">
              <span className="font-mono text-xs text-muted-foreground mb-6">COMMAND CENTER</span>
              <div className="flex flex-col gap-3">
                {["PING SATELLITE", "REFRESH SYSTEMS", "EMERGENCY SCAN"].map((cmd) => (
                  <button 
                    key={cmd}
                    onClick={() => handleCommand(cmd)}
                    className="w-full text-left px-4 py-3 bg-background/40 hover:bg-primary/10 border border-border hover:border-primary/50 text-foreground font-mono text-xs transition-colors"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
              
              {/* Console Output */}
              <div className="mt-6 flex-1 bg-black/50 border border-border/30 p-4 font-mono text-xs text-green-400 overflow-y-auto">
                <AnimatePresence>
                  {consoleOutput.map((line, i) => (
                    <motion.div 
                      key={i}
                      initial={{ opacity: 0, x: -5 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="mb-1"
                    >
                      {line}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>

          <div className="text-center py-12">
            <p className="font-mono text-muted-foreground text-xs uppercase mb-4">Mission analysis complete / Learn about the system</p>
            <Link href="/about" className="font-mono text-primary hover:text-foreground text-sm tracking-widest transition-colors">
              [ ABOUT PROJECT → ]
            </Link>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
