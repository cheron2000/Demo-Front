import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import MissionCard from "@/components/mission-card";
import { Link } from "wouter";

const MISSIONS = [
  { id: "M1", name: "LUNAR SURVEY", status: "Active", progress: 64, crew: 5, risk: "LOW", duration: "18 months", launch: 2024 },
  { id: "M2", name: "MARS RELAY", status: "Active", progress: 38, crew: 0, risk: "MEDIUM", duration: "36 months", launch: 2024 },
  { id: "M3", name: "DEEP SPACE PROBE", status: "En Route", progress: 12, crew: 0, risk: "HIGH", duration: "84 months", launch: 2025 },
  { id: "M4", name: "ORBITAL STATION", status: "Active", progress: 89, crew: 8, risk: "LOW", duration: "24 months", launch: 2023 },
  { id: "M5", name: "SOLAR OBSERVER", status: "Monitoring", progress: 71, crew: 0, risk: "LOW", duration: "12 months", launch: 2025 },
  { id: "M6", name: "EXPLORER X", status: "Preparing", progress: 5, crew: 3, risk: "MEDIUM", duration: "48 months", launch: 2026 },
];

export default function Missions() {
  const [selectedMission, setSelectedMission] = useState<typeof MISSIONS[0] | null>(null);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full min-h-screen px-6 py-12 md:px-12 lg:px-24"
    >
      <div className="max-w-7xl mx-auto">
        <header className="mb-16">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="inline-block px-3 py-1 bg-primary/10 border border-primary/30 text-primary font-mono text-xs tracking-widest mb-6"
          >
            ACTIVE MISSIONS
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-4xl md:text-5xl lg:text-6xl font-light text-foreground"
          >
            Monitoring Operations <br className="hidden md:block" />
            <span className="text-muted-foreground">Across Multiple Sectors</span>
          </motion.h1>
        </header>

        {/* Timeline */}
        <div className="relative w-full h-24 mb-16 hidden md:block">
          <div className="absolute top-1/2 left-0 w-full h-[1px] bg-border" />
          <div className="absolute inset-0 flex justify-between items-center px-12">
            {[2023, 2024, 2025, 2026].map((year, i) => (
              <motion.div 
                key={year}
                initial={{ opacity: 0, scale: 0 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.2 }}
                className="relative flex flex-col items-center"
              >
                <div className="w-3 h-3 rounded-full bg-primary/20 border border-primary/50 mb-2 shadow-[0_0_10px_hsl(var(--primary)_/_0.5)]" />
                <span className="font-mono text-xs text-muted-foreground">{year}</span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 relative">
          {MISSIONS.map((mission, i) => (
            <MissionCard 
              key={mission.id} 
              mission={mission} 
              delay={i * 0.1}
              onClick={() => setSelectedMission(mission)}
            />
          ))}
        </div>

        {/* Transition */}
        <div className="mt-32 text-center pb-20">
          <p className="font-mono text-muted-foreground text-sm tracking-widest mb-6 uppercase">Real-time systems data available</p>
          <Link href="/telemetry">
            <button className="px-8 py-4 bg-transparent text-foreground font-mono tracking-widest text-sm uppercase border border-border hover:border-primary hover:text-primary transition-colors cursor-pointer">
              OPEN TELEMETRY →
            </button>
          </Link>
        </div>
      </div>

      {/* Side Panel */}
      <AnimatePresence>
        {selectedMission && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-background/80 backdrop-blur-sm"
          >
            <div className="absolute inset-0" onClick={() => setSelectedMission(null)} />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md h-full bg-card border-l border-border p-8 flex flex-col shadow-2xl overflow-y-auto"
            >
              <button 
                onClick={() => setSelectedMission(null)}
                className="absolute top-6 right-6 text-muted-foreground hover:text-foreground text-2xl"
              >
                ×
              </button>
              
              <div className="mt-8 mb-12">
                <h2 className="text-3xl font-light mb-2">{selectedMission.name}</h2>
                <div className="flex items-center gap-3 font-mono text-sm">
                  <span className={`px-2 py-0.5 rounded-sm ${
                    selectedMission.status === 'Active' ? 'bg-primary/20 text-primary' : 
                    selectedMission.status === 'En Route' ? 'bg-blue-500/20 text-blue-400' :
                    selectedMission.status === 'Monitoring' ? 'bg-green-500/20 text-green-400' :
                    'bg-accent/20 text-accent'
                  }`}>
                    {selectedMission.status}
                  </span>
                  <span className="text-muted-foreground">ID: {selectedMission.id}</span>
                </div>
              </div>

              <div className="relative w-full aspect-square flex items-center justify-center mb-12">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="45" className="stroke-border fill-none" strokeWidth="2" />
                  <motion.circle 
                    cx="50" cy="50" r="45" 
                    className="stroke-primary fill-none drop-shadow-[0_0_8px_hsl(var(--primary))]" 
                    strokeWidth="4"
                    strokeDasharray="283"
                    initial={{ strokeDashoffset: 283 }}
                    animate={{ strokeDashoffset: 283 - (283 * selectedMission.progress) / 100 }}
                    transition={{ duration: 1.5, ease: "easeOut" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center font-mono">
                  <span className="text-4xl font-light text-primary">{selectedMission.progress}%</span>
                  <span className="text-xs text-muted-foreground">COMPLETION</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 font-mono text-sm">
                <div>
                  <div className="text-muted-foreground mb-1">CREW</div>
                  <div className="text-xl">{selectedMission.crew > 0 ? selectedMission.crew : "UNMANNED"}</div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-1">RISK LEVEL</div>
                  <div className={`text-xl ${selectedMission.risk === 'HIGH' ? 'text-destructive' : selectedMission.risk === 'MEDIUM' ? 'text-accent' : 'text-green-400'}`}>
                    {selectedMission.risk}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-1">DURATION</div>
                  <div className="text-xl">{selectedMission.duration}</div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-1">LAUNCH</div>
                  <div className="text-xl">{selectedMission.launch}</div>
                </div>
              </div>

              <div className="mt-auto pt-12">
                <div className="w-full h-[1px] bg-border mb-6" />
                <button className="w-full py-4 bg-primary/10 text-primary font-mono tracking-widest text-sm hover:bg-primary/20 transition-colors">
                  ACCESS FULL TELEMETRY
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
