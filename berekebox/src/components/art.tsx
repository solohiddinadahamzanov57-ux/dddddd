import type { Category } from "@/lib/types";

/** "Кочкор мүйүз" (ram's horn), the motif of Kyrgyz felt carpets. It is the brand's one ornament. */
const horn = "M0 34V8C0-14-32-16-32 6-32 20-13 20-14 8M0 8C0-14 32-16 32 6 32 20 13 20 14 8";

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect x="9" y="33" width="46" height="25" rx="6" fill="currentColor" />
      <path d="M32 34V22C32 5 9 4 9 18c0 9 12 9 12 1M32 22C32 5 55 4 55 18c0 9-12 9-12 1" fill="none" stroke="currentColor" strokeWidth="6.5" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-brand ${className}`}>
      <Logo className="size-8" />
      <span className="font-display text-lg font-bold tracking-tight">berekebox</span>
    </span>
  );
}

export function Ornament({ className, id }: { className?: string; id: string }) {
  return (
    <svg className={className} aria-hidden width="100%" height="100%">
      <defs>
        <pattern id={id} width="92" height="104" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round">
            <path d={horn} transform="translate(46 24)" />
            <path d={horn} transform="translate(0 76)" />
            <path d={horn} transform="translate(92 76)" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const panel: Record<Category, [string, string]> = {
  bakery: ["#ffd45e", "#f9c23a"],
  samsa: ["#ff9360", "#f67e47"],
  sweets: ["#ffb9cf", "#fba3bf"],
  coffee: ["#a5d6ee", "#8ac7e4"],
  meals: ["#8fd3a2", "#77c48d"],
  grocery: ["#c6dd67", "#b4ce4c"],
};

const Non = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <circle r="40" fill="#d98a35" />
    <circle r="36" fill="#eba84f" />
    <circle r="23" fill="#f6cd86" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <g key={a} transform={`rotate(${a})`} fill="#b86a20">
        <circle cy="-14" r="1.9" />
        <circle cy="-7" r="1.6" />
      </g>
    ))}
    <g fill="#fff3d6">
      <ellipse cx="-29" cy="-8" rx="2.6" ry="1.5" transform="rotate(30 -29 -8)" />
      <ellipse cx="-22" cy="-21" rx="2.6" ry="1.5" />
      <ellipse cx="4" cy="-30" rx="2.6" ry="1.5" transform="rotate(-20 4 -30)" />
      <ellipse cx="24" cy="-18" rx="2.6" ry="1.5" transform="rotate(50 24 -18)" />
    </g>
  </g>
);
const Loaf = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <rect x="-17" y="-62" width="34" height="112" rx="17" fill="#c8752a" />
    <rect x="-13" y="-58" width="22" height="104" rx="11" fill="#dc9242" />
    <g stroke="#f8d9a0" strokeWidth="6" strokeLinecap="round">
      <path d="M-8-38 8-46M-8-18 8-26M-8 2 8-6" />
    </g>
  </g>
);
const Samsa = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M0-38Q5-38 9-31L42 24Q47 34 36 35H-36Q-47 34-42 24L-9-31Q-5-38 0-38Z" fill="#c26a1f" />
    <path d="M0-31 35 26H-35Z" fill="#e79d3f" stroke="#e79d3f" strokeWidth="6" strokeLinejoin="round" />
    <path d="M0-31V-2M-33 25 0-2 33 25" fill="none" stroke="#b9651d" strokeWidth="3.5" strokeLinecap="round" />
    <g fill="#fff0cd">
      <circle cx="-9" cy="9" r="2" /><circle cx="9" cy="-6" r="2" /><circle cx="1" cy="15" r="2" /><circle cx="-13" cy="20" r="2" /><circle cx="16" cy="19" r="2" /><circle cx="-6" cy="-10" r="2" />
    </g>
  </g>
);
const Cupcake = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-25 2h50l-7 42h-36Z" fill="#7a3f8f" />
    <path d="M-13 4l3 38M0 4v38M13 4l-3 38" stroke="#97599f" strokeWidth="4" />
    <path d="M-31 4c-5-15 8-19 10-20 0-12 10-14 12-15C-5-42 9-42 11-30c11 2 11 11 10 15 11 2 15 11 9 19Z" fill="#fff6ef" />
    <path d="M-21-14C-8-6 8-8 20-15M-9-29C-2-25 6-26 11-29" stroke="#f3d3d4" strokeWidth="4" fill="none" strokeLinecap="round" />
    <circle cy="-43" r="8" fill="#d62f4b" />
  </g>
);
const Cake = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-40-12 34-32Q42-33 42-24V34H-40Z" fill="#5b2f1e" />
    <path d="M-40 0H42v9H-40ZM-40 19H42v8H-40Z" fill="#ffe9c9" />
    <path d="M-40-12 34-32Q42-33 42-24V-9H-40Z" fill="#e8476a" />
    <circle cx="16" cy="-35" r="8" fill="#fff6ef" />
  </g>
);
const Croissant = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-52 24C-56-18-26-38 0-38S56-18 52 24C51 34 40 33 36 24 28 4 14-2 0-2S-28 4-36 24C-40 33-51 34-52 24Z" fill="#cc7a28" />
    <path d="M-19-35-10-3Q0-5 10-3L19-35Q0-41-19-35Z" fill="#efae55" />
    <path d="M-41-21-27 7Q-21 1-14-1L-23-34Q-34-30-41-21ZM41-21 27 7Q21 1 14-1L23-34Q34-30 41-21Z" fill="#e09a40" />
  </g>
);
const Cup = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-24-40H24L17 48H-17Z" fill="#fffaf0" />
    <path d="M-22-14H22L19 20H-19Z" fill="#14693f" />
    <rect x="-29" y="-50" width="58" height="13" rx="5" fill="#3a2a20" />
    <rect x="-22" y="-59" width="44" height="12" rx="5" fill="#4d382b" />
  </g>
);
const Bowl = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-56 2C-50-34-24-46 0-46S50-34 56 2Z" fill="#f4b63f" />
    <g fill="#fbd98a"><ellipse cx="-30" cy="-14" rx="7" ry="3" transform="rotate(-30 -30 -14)" /><ellipse cx="-6" cy="-32" rx="7" ry="3" transform="rotate(20 -6 -32)" /><ellipse cx="32" cy="-18" rx="7" ry="3" transform="rotate(35 32 -18)" /><ellipse cx="14" cy="-10" rx="7" ry="3" /></g>
    <g stroke="#e2571c" strokeWidth="6" strokeLinecap="round"><path d="M-22-28-9-20M22-32 12-22M-42-6-30-3M36-6 44-9" /></g>
    <g fill="#7a3b1d"><rect x="-15" y="-19" width="19" height="14" rx="5" /><rect x="15" y="-46" width="19" height="14" rx="5" transform="rotate(15 24 -39)" /></g>
    <path d="M-62 0H62C60 36 34 52 0 52S-60 36-62 0Z" fill="#fdfdfb" />
    <path d="M-59 12H59" stroke="#1f5fa8" strokeWidth="6" />
    <path d="M-50 25Q-42 16-34 25T-18 25 -2 25 14 25 30 25 46 25" stroke="#1f5fa8" strokeWidth="4" fill="none" />
  </g>
);
const Apple = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M0-20C-12-30-34-24-33 3-32 28-14 38 0 31 14 38 32 28 33 3 34-24 12-30 0-20Z" fill="#d93a34" />
    <path d="M-21-6Q-20-15-12-16" stroke="#ff9c8f" strokeWidth="5" fill="none" strokeLinecap="round" />
    <path d="M0-19Q-1-32 6-38" stroke="#5a3a1e" strokeWidth="4.5" fill="none" strokeLinecap="round" />
    <path d="M6-28Q18-42 28-32 20-20 6-28Z" fill="#2f8a4b" />
  </g>
);
const Milk = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-24-28-13-52H13L24-28V52H-24Z" fill="#fbfdff" />
    <rect x="-14" y="-62" width="28" height="12" rx="3" fill="#2d74b8" />
    <path d="M-24-28H24V-4Q12 6 0-4T-24-4Z" fill="#2d74b8" />
  </g>
);
const Greens = ({ x, y, r = 0, s = 1 }: P) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-10 46-6 0M4 46 4-8M16 46 16 0" stroke="#5fae4d" strokeWidth="7" strokeLinecap="round" />
    <g fill="#26803f"><circle cx="-14" cy="-10" r="17" /><circle cx="5" cy="-25" r="19" /><circle cx="23" cy="-8" r="17" /></g>
    <g fill="#3a9c53"><circle cx="-10" cy="-14" r="8" /><circle cx="8" cy="-30" r="9" /><circle cx="25" cy="-12" r="8" /></g>
  </g>
);
type P = { x: number; y: number; r?: number; s?: number };

const contents: Record<Category, React.ReactNode[]> = {
  bakery: [
    <><Loaf x={206} y={92} r={18} /><Non x={128} y={88} r={-12} s={1.12} /><Non x={176} y={112} r={20} s={0.8} /></>,
    <><Loaf x={112} y={92} r={-16} /><Loaf x={148} y={84} r={4} /><Non x={198} y={94} r={10} s={1.08} /></>,
  ],
  samsa: [
    <><Samsa x={118} y={92} r={-14} s={1.05} /><Samsa x={204} y={92} r={16} s={1.05} /><Samsa x={161} y={82} r={2} s={1.12} /></>,
    <><Samsa x={196} y={80} r={24} /><Samsa x={136} y={86} r={-8} s={1.25} /></>,
  ],
  sweets: [
    <><Cake x={196} y={94} r={7} s={1.02} /><Cupcake x={126} y={96} r={-9} s={1.14} /></>,
    <><Cupcake x={112} y={98} r={-12} /><Cupcake x={208} y={98} r={12} /><Cupcake x={160} y={92} s={1.15} /></>,
  ],
  coffee: [
    <><Cup x={206} y={84} r={8} /><Croissant x={138} y={96} r={-12} s={1.05} /></>,
    <><Croissant x={186} y={92} r={14} s={1.05} /><Cup x={114} y={86} r={-7} /></>,
  ],
  meals: [<Bowl key="a" x={160} y={92} s={1.12} />, <><Non x={210} y={80} r={12} s={0.9} /><Bowl x={146} y={96} s={1.02} r={-3} /></>],
  grocery: [
    <><Milk x={208} y={86} r={9} /><Greens x={112} y={88} r={-12} /><Apple x={162} y={104} s={1.02} /></>,
    <><Greens x={206} y={88} r={12} /><Milk x={158} y={80} r={-4} /><Apple x={114} y={102} r={-10} /></>,
  ],
};

/** Brand illustration used until a venue has its own photo. `seed` picks the variation. */
export function BoxArt({ category, seed = 0, className = "", dim }: { category: Category; seed?: number; className?: string; dim?: boolean }) {
  const [bg, tone] = panel[category];
  const variants = contents[category];
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className={`${className} ${dim ? "opacity-60 grayscale" : ""}`} aria-hidden>
      <rect width="320" height="200" fill={bg} />
      <g fill="none" stroke={tone} strokeWidth="20" strokeLinecap="round">
        <path d={horn} transform="translate(160 74) scale(3.3)" strokeWidth="7" />
        <path d={horn} transform="translate(8 150) scale(1.9)" strokeWidth="8" />
        <path d={horn} transform="translate(312 150) scale(1.9)" strokeWidth="8" />
      </g>
      <path d="M70 128 86 108H234L250 128Z" fill="#8a5a30" />
      {variants[seed % variants.length]}
      <path d="M70 128 44 146 54 158 80 142ZM250 128 276 146 266 158 240 142Z" fill="#b98050" />
      <path d="M70 128H250L242 204H78Z" fill="#d9a56c" />
      <path d="M70 128H250L249 138H71Z" fill="#c89058" />
      <g transform="translate(160 176) scale(.42)" fill="none" stroke="#8a5a30" strokeWidth="9" strokeLinecap="round"><path d={horn} transform="translate(0 -20)" /></g>
    </svg>
  );
}
