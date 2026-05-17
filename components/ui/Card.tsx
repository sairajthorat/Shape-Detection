import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  glow?: boolean;
  glowColor?: "cyan" | "purple" | "emerald" | "amber" | "default";
}

export function Card({
  children,
  className = "",
  glow = false,
  glowColor = "default",
  ...props
}: CardProps) {
  const glowShadows = {
    default: "hover:shadow-[0_0_20px_rgba(255,255,255,0.03)]",
    cyan: "hover:shadow-[0_0_30px_rgba(6,182,212,0.15)] border-cyan-500/20 hover:border-cyan-500/35",
    purple:
      "hover:shadow-[0_0_30px_rgba(168,85,247,0.15)] border-purple-500/20 hover:border-purple-500/35",
    emerald:
      "hover:shadow-[0_0_30px_rgba(16,185,129,0.15)] border-emerald-500/20 hover:border-emerald-500/35",
    amber:
      "hover:shadow-[0_0_30px_rgba(245,158,11,0.15)] border-amber-500/20 hover:border-amber-500/35",
  };

  return (
    <div
      className={`bg-zinc-950/40 backdrop-blur-md border border-zinc-800/80 rounded-2xl p-6 transition-all duration-300 ${
        glow ? glowShadows[glowColor] : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
