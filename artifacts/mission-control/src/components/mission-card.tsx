import { motion } from "framer-motion";

interface Mission {
  id: string;
  name: string;
  status: string;
  progress: number;
  crew: number;
  risk: string;
  duration: string;
  launch: number;
}

interface MissionCardProps {
  mission: Mission;
  delay: number;
  onClick: () => void;
}

export default function MissionCard({ mission, delay, onClick }: MissionCardProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active': return 'bg-primary/20 text-primary border-primary/30';
      case 'En Route': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'Monitoring': return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'Preparing': return 'bg-accent/20 text-accent border-accent/30';
      default: return 'bg-muted/20 text-muted border-muted/30';
    }
  };

  return (
    <motion.div
      layoutId={`card-${mission.id}`}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5 }}
      onClick={onClick}
      className="glass-panel p-6 cursor-pointer group relative overflow-hidden flex flex-col h-full hover:border-primary/50 transition-colors"
    >
      <div className="absolute top-0 right-0 p-4 font-mono text-xs text-muted-foreground opacity-50 group-hover:opacity-100 transition-opacity">
        {mission.launch}
      </div>
      
      <div className="flex flex-col h-full z-10">
        <div className="mb-4">
          <span className={`inline-block px-2 py-1 border font-mono text-xs mb-3 ${getStatusColor(mission.status)}`}>
            {mission.status}
          </span>
          <h3 className="text-xl font-light tracking-wide">{mission.name}</h3>
        </div>
        
        <div className="mt-auto pt-6 opacity-60 group-hover:opacity-100 transition-opacity">
          <div className="flex justify-between font-mono text-xs mb-2">
            <span className="text-muted-foreground">PROGRESS</span>
            <span className="text-primary">{mission.progress}%</span>
          </div>
          <div className="w-full h-1 bg-background/50 rounded-full overflow-hidden">
            <motion.div 
              className="h-full bg-primary"
              initial={{ width: 0 }}
              whileInView={{ width: `${mission.progress}%` }}
              transition={{ duration: 1, delay: delay + 0.2 }}
            />
          </div>
          
          <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-xs text-muted-foreground h-0 overflow-hidden group-hover:h-auto transition-all duration-300">
            <div>
              <span className="block opacity-50">CREW</span>
              <span className="text-foreground">{mission.crew}</span>
            </div>
            <div>
              <span className="block opacity-50">RISK</span>
              <span className="text-foreground">{mission.risk}</span>
            </div>
            <div>
              <span className="block opacity-50">DUR</span>
              <span className="text-foreground">{mission.duration.split(' ')[0]}mo</span>
            </div>
          </div>
        </div>
      </div>
      
      {/* Hover glow */}
      <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
    </motion.div>
  );
}
