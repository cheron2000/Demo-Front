import { motion } from "framer-motion";
import { SiReact, SiGreensock, SiFramer, SiTailwindcss, SiThreedotjs } from "react-icons/si";
import { LineChart, Github, Linkedin, Code } from "lucide-react";

export default function About() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full flex flex-col"
    >
      <section className="min-h-screen pt-32 px-6 flex flex-col items-center">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-2xl"
        >
          <span className="font-mono text-xs tracking-widest text-primary/70 mb-4 block">ABOUT THE PROJECT</span>
          <h1 className="text-4xl md:text-6xl font-light mb-6">Space Mission Control</h1>
          <p className="text-lg text-muted-foreground">
            A demonstration of modern interactive web experiences. 
            Built to showcase animation, layout structure, and thematic discipline.
          </p>
        </motion.div>

        {/* Architecture Diagram */}
        <div className="mt-32 w-full max-w-lg flex flex-col items-center gap-2">
          {["USER", "FRONTEND", "TELEMETRY ENGINE", "VISUALIZATION LAYER"].map((layer, i) => (
            <div key={layer} className="flex flex-col items-center">
              {i > 0 && (
                <motion.div 
                  initial={{ height: 0 }}
                  whileInView={{ height: 40 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5 }}
                  className="w-[1px] bg-primary/50"
                />
              )}
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i > 0 ? 0.5 : 0 }}
                className="w-64 py-4 border border-border bg-card text-center font-mono text-sm tracking-widest text-foreground shadow-lg"
              >
                {layer}
              </motion.div>
            </div>
          ))}
        </div>
      </section>

      {/* Tech Stack */}
      <section className="py-32 px-6 bg-primary/5 border-y border-border">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-mono text-xs tracking-widest text-primary/70 mb-12 text-center">TECHNOLOGY STACK</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { icon: SiReact, name: "React", desc: "UI Architecture", color: "text-[#61DAFB]" },
              { icon: SiThreedotjs, name: "Three.js", desc: "WebGL Starfield", color: "text-white" },
              { icon: SiGreensock, name: "GSAP", desc: "Timeline execution", color: "text-[#88CE02]" },
              { icon: SiFramer, name: "Framer Motion", desc: "Fluid transitions", color: "text-white" },
              { icon: SiTailwindcss, name: "Tailwind CSS", desc: "Utility styling", color: "text-[#06B6D4]" },
              { icon: LineChart, name: "Recharts", desc: "Data visualization", color: "text-primary" }
            ].map((tech, i) => (
              <motion.div 
                key={tech.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="glass-panel p-6 flex items-start gap-4 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_4px_20px_hsl(var(--primary)_/_0.1)] transition-all duration-300"
              >
                <tech.icon className={`w-8 h-8 ${tech.color}`} />
                <div>
                  <h3 className="font-mono text-lg mb-1">{tech.name}</h3>
                  <p className="text-sm text-muted-foreground">{tech.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Dev Log */}
      <section className="py-32 px-6">
        <div className="max-w-3xl mx-auto relative border-l border-border pl-8 ml-4 md:ml-auto">
          {[
            { day: "Day 1", title: "Mission Concept", desc: "Architecture planned, stack selected" },
            { day: "Day 3", title: "3D Prototype", desc: "Starfield and orbital visualization built" },
            { day: "Day 5", title: "Telemetry System", desc: "Live data simulation and charts" },
            { day: "Day 7", title: "Deployment", desc: "Mission launched" }
          ].map((log, i) => (
            <motion.div 
              key={log.day}
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.5 }}
              className="relative mb-16 last:mb-0"
            >
              <div className="absolute -left-[41px] top-1 w-4 h-4 rounded-full bg-background border-2 border-primary shadow-[0_0_10px_hsl(var(--primary)_/_0.5)]" />
              <div className="font-mono text-xs text-primary mb-2">{log.day}</div>
              <h3 className="text-xl font-light mb-2">{log.title}</h3>
              <p className="text-muted-foreground">{log.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Final Transmission */}
      <section className="relative h-screen w-full flex flex-col items-center justify-center overflow-hidden bg-black text-center px-6">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-primary/10 via-background to-background pointer-events-none" />
        
        <div className="z-10 flex flex-col items-center">
          <motion.div 
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 2 }}
            className="font-mono text-xl tracking-widest text-muted-foreground/30 mb-8"
          >
            TRANSMISSION COMPLETE
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 1, delay: 1 }}
            className="text-2xl md:text-3xl font-light mb-4"
          >
            Thank you for visiting
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.5, delay: 2 }}
            className="text-5xl md:text-7xl font-bold tracking-widest text-primary mb-6"
          >
            MISSION CONTROL
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 2, delay: 3.5 }}
            className="text-muted-foreground text-sm"
          >
            See you on the next mission.
          </motion.div>
        </div>

        {/* Slow moving satellite SVG across bottom */}
        <div className="absolute bottom-10 left-0 w-full overflow-hidden h-12 pointer-events-none opacity-30">
          <motion.svg 
            initial={{ x: "-100%" }}
            animate={{ x: "100vw" }}
            transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
            className="h-full" 
            viewBox="0 0 100 100" 
            width="50"
          >
            <rect x="20" y="40" width="60" height="20" fill="currentColor" className="text-primary" />
            <rect x="0" y="30" width="15" height="40" fill="currentColor" className="text-muted-foreground" />
            <rect x="85" y="30" width="15" height="40" fill="currentColor" className="text-muted-foreground" />
          </motion.svg>
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full border-t border-border bg-background py-8 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <a href="#" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
              <Github className="w-4 h-4" /> GitHub
            </a>
            <a href="#" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
              <Linkedin className="w-4 h-4" /> LinkedIn
            </a>
            <a href="#" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
              <Code className="w-4 h-4" /> Source Code
            </a>
          </div>
          
          <button 
            onClick={scrollToTop}
            className="px-6 py-2 border border-primary/30 text-primary font-mono text-xs hover:bg-primary/10 transition-colors"
          >
            LAUNCH AGAIN
          </button>
          
          <div className="font-mono text-xs text-muted-foreground">
            © 2026 Mission Control. All systems nominal.
          </div>
        </div>
      </footer>
    </motion.div>
  );
}
