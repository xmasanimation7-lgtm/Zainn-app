import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import zainnLogo from "@/assets/zainn-logo.png";

export default function Splash() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const [animationPhase, setAnimationPhase] = useState(0);

  useEffect(() => {
    const timer1 = setTimeout(() => setAnimationPhase(1), 100);
    const timer2 = setTimeout(() => setAnimationPhase(2), 800);
    const timer3 = setTimeout(() => setAnimationPhase(3), 1800);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  useEffect(() => {
    if (loading) return;

    const timer = setTimeout(() => {
      if (!user) {
        navigate("/auth", { replace: true });
      } else if (role === "general_admin") {
        navigate("/platform", { replace: true });
      } else if (role === "admin") {
        navigate("/admin", { replace: true });
      } else {
        navigate("/employee", { replace: true });
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [user, role, loading, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center gradient-hero overflow-hidden relative">
      {/* Animated background orbs */}
      <div className="absolute inset-0">
        <div className="absolute top-1/4 left-1/4 h-64 w-64 rounded-full bg-primary/10 blur-3xl float-effect" />
        <div className="absolute bottom-1/4 right-1/4 h-80 w-80 rounded-full bg-primary/5 blur-3xl float-effect" style={{ animationDelay: '3s' }} />
        <div className="absolute top-1/2 right-1/3 h-40 w-40 rounded-full bg-accent/5 blur-3xl float-effect" style={{ animationDelay: '1.5s' }} />
        {/* Grid pattern */}
        <div className="absolute inset-0 opacity-[0.03]" style={{
          backgroundImage: 'linear-gradient(hsl(var(--primary) / 0.5) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary) / 0.5) 1px, transparent 1px)',
          backgroundSize: '80px 80px'
        }} />
      </div>

      <div 
        className={`text-center transition-all duration-700 ease-out relative z-10 ${
          animationPhase === 0 
            ? 'opacity-0 scale-90' 
            : animationPhase === 1 
            ? 'opacity-100 scale-95' 
            : animationPhase === 2 
            ? 'opacity-100 scale-100' 
            : 'opacity-0 scale-105'
        }`}
      >
        <div className="relative inline-flex items-center justify-center">
          {/* Outer glow rings */}
          <div 
            className={`absolute h-44 w-44 rounded-3xl border border-white/5 transition-all duration-1000 ${
              animationPhase >= 1 ? 'opacity-100 scale-100 rotate-6' : 'opacity-0 scale-75'
            }`}
          />
          <div 
            className={`absolute h-40 w-40 rounded-3xl border border-white/10 transition-all duration-700 ${
              animationPhase >= 1 ? 'opacity-100 scale-100 -rotate-3' : 'opacity-0 scale-75'
            }`}
          />
          <div 
            className={`absolute h-36 w-36 rounded-2xl bg-primary/20 blur-2xl transition-opacity duration-500 ${
              animationPhase >= 1 ? 'animate-pulse-soft' : 'opacity-0'
            }`}
          />
          <div 
            className={`relative h-28 w-28 rounded-2xl bg-white/10 backdrop-blur-xl flex items-center justify-center overflow-hidden border border-white/20 transition-all duration-500 ${
              animationPhase >= 2 ? '' : ''
            }`}
            style={{ 
              boxShadow: animationPhase >= 2 
                ? '0 20px 60px -15px hsla(174, 62%, 48%, 0.5), 0 0 40px hsla(174, 62%, 48%, 0.2)' 
                : '0 10px 30px -10px hsla(0, 0%, 0%, 0.3)'
            }}
          >
            <img 
              src={zainnLogo} 
              alt="Zainn Logo" 
              className="h-24 w-24 object-contain"
            />
          </div>
        </div>

        <h1 
          className={`mt-8 text-5xl font-bold text-white tracking-tight transition-all duration-500 delay-300 ${
            animationPhase >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
        >
          Zainn
        </h1>
        <p 
          className={`mt-3 text-lg text-white/60 font-light transition-all duration-500 delay-500 ${
            animationPhase >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
        >
          Workforce Management
        </p>

        <div 
          className={`mt-10 flex justify-center transition-opacity duration-500 delay-700 ${
            animationPhase >= 1 ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="flex gap-2">
            <div className="glow-dot animate-bounce" style={{ animationDelay: "0ms" }} />
            <div className="glow-dot animate-bounce" style={{ animationDelay: "150ms" }} />
            <div className="glow-dot animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
