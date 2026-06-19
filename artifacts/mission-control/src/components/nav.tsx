import { Link, useLocation } from "wouter";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";

export default function Nav() {
  const [location] = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { href: "/", label: "HOME" },
    { href: "/missions", label: "MISSIONS" },
    { href: "/telemetry", label: "TELEMETRY" },
    { href: "/about", label: "ABOUT" },
  ];

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300 border-b",
        scrolled
          ? "bg-background/80 backdrop-blur-md border-border"
          : "bg-transparent border-transparent"
      )}
    >
      <div className="container mx-auto px-6 h-20 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-primary animate-pulse" />
          <span className="font-mono font-bold text-lg tracking-widest text-primary">
            MISSION CONTROL
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href}>
              <div
                className={cn(
                  "font-mono text-sm tracking-widest transition-colors cursor-pointer relative",
                  location === link.href || (link.href !== "/" && location.startsWith(link.href))
                    ? "text-primary"
                    : "text-muted hover:text-foreground"
                )}
              >
                {link.label}
                {(location === link.href || (link.href !== "/" && location.startsWith(link.href))) && (
                  <span className="absolute -bottom-2 left-0 right-0 h-0.5 bg-primary rounded-full shadow-[0_0_8px_hsl(var(--primary))]" />
                )}
              </div>
            </Link>
          ))}
        </nav>
      </div>
      <div className={cn("h-[1px] w-full bg-border transition-opacity duration-300", scrolled ? "opacity-100" : "opacity-30")} />
    </header>
  );
}
