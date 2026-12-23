/** The train in miniature. It is the loading bar, the map and the menu. */
const INK = "#0d1734";
const LINE = "#ecdcb6";

const spin = (cx: number, cy: number, r: number, k: string) => (
  <g key={k}>
    <circle cx={cx} cy={cy} r={r} fill={INK} stroke={LINE} strokeWidth="1.1" />
    <circle cx={cx} cy={cy} r={r * 0.28} fill={LINE} />
  </g>
);

export function EngineMark({ lit = true }: { lit?: boolean }) {
  return (
    <svg viewBox="0 0 104 36" className="block h-auto w-full overflow-visible" aria-hidden="true">
      <g fill={INK} stroke={LINE} strokeWidth="1.1" strokeLinejoin="round">
        <path d="M13 13V7l-2-3h10l-2 3v6" />
        <path d="M31 13a4 4 0 0 1 8 0" fill="#c9923a" />
        <path d="M43 13v-3h4v3" fill="#c9923a" />
        <path d="M8 25v-9a3 3 0 0 1 3-3h43v12z" />
        <path d="M54 26V9h16v17z" />
        <path d="M50 9q11-5 24 0z" />
        <path d="M3 25h69v3H3z" />
        <path d="M76 26V14h25v12z" />
        <path d="M79 14q4-4 8-2t10 2" />
        <path d="M74 25h29v3H74z" />
        <path d="M1.5 23v6" strokeWidth="2" />
      </g>
      <path d="M20 13v12M30 13v12M42 13v12" stroke="#c9923a" strokeWidth="1" fill="none" />
      <rect x="58" y="12.5" width="8" height="6" rx="1" fill={lit ? "#ffbe62" : "#26345f"} className="transition-colors duration-700" />
      <circle cx="8.5" cy="11" r="2.4" fill={lit ? "#ffe0a0" : "#26345f"} stroke={LINE} strokeWidth="0.8" className="transition-colors duration-700" />
      {[10, 19].map((x) => spin(x, 31.4, 3.2, `a${x}`))}
      {[32, 45, 58].map((x) => spin(x, 29, 5.6, `b${x}`))}
      {[69].map((x) => spin(x, 31.4, 3.2, `c${x}`))}
      {[82, 95].map((x) => spin(x, 31, 3.6, `d${x}`))}
    </svg>
  );
}

const BODY = ["#27578f", "#23573f", "#1b7f88", "#a84b25", "#2f2c7c"];

export function CoachMark({ i, lit, now = false }: { i: number; lit: boolean; now?: boolean }) {
  const glass = lit ? (now ? "#ffd27e" : "#eda64c") : "#1b2850";
  return (
    <svg viewBox="0 0 66 36" className="block h-auto w-full overflow-visible" aria-hidden="true">
      <path d="M-2 26h70" stroke={LINE} strokeWidth="1.2" />
      <g stroke={LINE} strokeWidth="1.1" strokeLinejoin="round">
        <path d="M9 9V7a2 2 0 0 1 2-2h44a2 2 0 0 1 2 2v2z" fill={INK} />
        <path d="M2 27V12a3 3 0 0 1 3-3h56a3 3 0 0 1 3 3v15z" fill={BODY[i]} />
      </g>
      <path d="M2.6 12.6h60.8v8.6H2.6z" fill="#e9d8b2" />
      {[6, 14, 22, 39, 47, 55].map((x) => (
        <path key={x} d={`M${x} 20v-4.4a2.4 2 0 0 1 5 0V20z`} fill={glass} className="transition-colors duration-700" />
      ))}
      <path d="M30 26.4v-11a3 2.4 0 0 1 6 0v11z" fill={now ? "#ffe6ae" : "#5b2814"} className="transition-colors duration-700" />
      {now && <path d="M5 5.9h56" stroke="#ffd27e" strokeWidth="1.4" strokeDasharray="4 2.2" />}
      {[12, 20, 46, 54].map((x) => spin(x, 31.4, 3.2, `w${x}`))}
    </svg>
  );
}
