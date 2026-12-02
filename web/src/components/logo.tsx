import { SITE } from "@/config/site";

/** The Bounties mark: a target, coral rings around an ice-blue centre. Drawn on a 64 grid. */
export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(255,138,122,0.45))" } : undefined}>
      <circle cx="32" cy="32" r="22" stroke="#FF8A7A" strokeWidth="4.5" />
      <circle cx="32" cy="32" r="12" stroke="#FF8A7A" strokeWidth="4.5" />
      <circle cx="32" cy="32" r="4.5" fill="#9BD4FF" />
    </svg>
  );
}

/** The brand name as a logo, with a coral first letter. */
export function Wordmark({ className = "" }: { className?: string }) {
  const name = SITE.brand.name;
  return (
    <span className={`font-semibold tracking-tight ${className}`}>
      <span className="text-gold">{name.slice(0, 1)}</span>
      {name.slice(1)}
    </span>
  );
}
