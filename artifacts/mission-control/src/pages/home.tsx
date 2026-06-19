import { motion } from "framer-motion";
import { Link } from "wouter";
import { useEffect, useState } from "react";
import { Activity, Globe, Database, ChevronDown } from "lucide-react";

export default function Home() {
  const [sats, setSats] = useState(0);
  const [missions, setMissions] = useState(0);
  
  useEffect(() => {
    const duration = 2000;
    const steps = 60;
    const interval = duration / steps;
    let step = 0;

    const timer = setInterval(() => {
      step++;
      setSats(Math.floor((step / steps) * 6));
      setMissions(Math.floor((step / steps) * 4));
      if (step >= steps) clearInterval(timer);
    }, interval);

    return () => clearInterval(timer);
  }, []);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full flex flex-col items-center overflow-x-hidden text-foreground pb-20"
    >
      <section className="relative w-full h-[calc(100vh-5rem)] flex flex-col justify-center px-6 md:px-12 lg:px-24">
        <div className="z-10 max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <h1 className="text-6xl md:text-8xl lg:text-9xl font-bold tracking-widest text-primary leading-none mix-blend-screen">
              SYSTEMS
            </h1>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
            className="overflow-hidden"
          >
            <h1 className="text-6xl md:text-8xl lg:text-9xl font-light tracking-widest text-foreground leading-none mix-blend-screen">
              ONLINE
            </h1>
          </motion.div>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 0.8 }}
            className="mt-6 font-mono text-muted-foreground tracking-widest text-sm md:text-base uppercase"
          >
            Mission Operations Center — Sector 7
          </motion.p>

          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1.2 }}
            className="mt-12 flex flex-wrap gap-8 font-mono text-sm border-l-2 border-primary/30 pl-4"
          >
            <div>
              <span className="text-muted-foreground">SATELLITES:</span>{" "}
              <span className="text-primary font-bold">{sats} ACTIVE</span>
            </div>
            <div>
              <span className="text-muted-foreground">MISSIONS:</span>{" "}
              <span className="text-primary font-bold">{missions} NOMINAL</span>
            </div>
            <div>
              <span className="text-muted-foreground">SIGNAL:</span>{" "}
              <span className="text-accent font-bold animate-pulse">STRONG</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1.5 }}
            className="mt-16"
          >
            <Link href="/missions">
              <button className="group relative px-8 py-4 bg-primary/10 text-primary font-mono tracking-widest text-sm uppercase overflow-hidden border border-primary/20 hover:border-primary transition-colors cursor-pointer">
                <span className="relative z-10 flex items-center gap-2">
                  ACCESS MISSIONS <span className="group-hover:translate-x-1 transition-transform">→</span>
                </span>
                <div className="absolute inset-0 bg-primary/20 translate-y-[100%] group-hover:translate-y-0 transition-transform duration-300 ease-out" />
              </button>
            </Link>
          </motion.div>
        </div>

        {/* CSS Orbital visualization behind/beside hero */}
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[600px] h-[600px] pointer-events-none opacity-20 md:opacity-40 blur-[1px]">
          <div className="absolute inset-0 rounded-full border border-primary/30 animate-[spin_60s_linear_infinite]" />
          <div className="absolute inset-[10%] rounded-full border border-primary/20 animate-[spin_45s_linear_infinite_reverse]" />
          <div className="absolute inset-[20%] rounded-full border border-primary/10 animate-[spin_30s_linear_infinite]" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-primary shadow-[0_0_20px_hsl(var(--primary))]" />
          
          <div className="absolute top-0 left-1/2 w-2 h-2 rounded-full bg-accent animate-[spin_2s_linear_infinite]" />
        </div>

        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2, duration: 1 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-muted-foreground font-mono text-xs"
        >
          <span>SCROLL TO EXPLORE</span>
          <ChevronDown className="w-4 h-4 animate-bounce" />
        </motion.div>
      </section>

      <section className="w-full max-w-6xl mx-auto px-6 py-32">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            { title: "REAL-TIME TELEMETRY", icon: Activity, value: "1,024/s" },
            { title: "MISSION OPERATIONS", icon: Globe, value: "4 ACTIVE" },
            { title: "SYSTEM ANALYTICS", icon: Database, value: "99.9%" }
          ].map((feature, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.6, delay: i * 0.2 }}
              className="glass-panel p-8 flex flex-col gap-6 relative group overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <feature.icon className="w-8 h-8 text-primary" />
              <div>
                <h3 className="text-lg font-mono tracking-widest mb-2">{feature.title}</h3>
                <div className="text-3xl font-light text-muted-foreground font-mono">
                  {feature.value}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      <motion.div 
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        className="w-full bg-primary/5 border-t border-primary/20 py-4 mt-20"
      >
        <div className="container mx-auto px-6 flex items-center justify-between font-mono text-xs text-primary/70">
          <span className="animate-pulse">ENTERING MISSION CONTROL...</span>
          <span>SYS_VER_9.0.4</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
