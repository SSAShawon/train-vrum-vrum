import { PLACES } from "../journey/story";
import { CoachMark, EngineMark } from "./TrainMark";

interface Props {
  show: boolean;
  /** -1 on the engine, 0-4 at a coach, 5 at the terminus. */
  at: number;
  seen: number;
  hint: boolean;
  onGo: (coach: number) => void;
}

/** The only navigation: a small train at the foot of the page. Each coach is a stop. */
export function TrainNav({ show, at, seen, hint, onGo }: Props) {
  const label =
    "pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-[3px] bg-night px-2.5 py-1 font-display text-[0.95rem] leading-tight text-cream opacity-0 shadow-[inset_0_0_0_1px_rgba(236,220,182,.4)] transition duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100";
  const stop = "group relative block cursor-pointer pb-1.5 pt-4 outline-none";
  return (
    <nav
      aria-label="Coaches"
      inert={!show}
      className={`fixed inset-x-0 bottom-0 z-30 transition-[transform,opacity] duration-[1400ms] ease-[cubic-bezier(.2,.8,.2,1)] ${show ? "translate-x-0 opacity-100" : "translate-x-[60vw] opacity-0"}`}
    >
      <p className={`mb-1 text-center text-[1rem] text-cream transition-opacity duration-500 [text-shadow:0_1px_10px_rgba(8,14,36,.9)] ${hint ? "opacity-100" : "opacity-0"}`}>
        Scroll to travel
      </p>
      <ol className="pointer-events-auto mx-auto flex w-[min(94vw,470px)] items-end pb-[max(10px,env(safe-area-inset-bottom))]">
        <li className="flex-[104]">
          <button type="button" className={`${stop} w-full`} onClick={() => onGo(-1)} aria-label="Back to the engine, where the journey begins" aria-current={at === -1 ? "step" : undefined}>
            <span className={label}>The beginning</span>
            <span className="block transition-transform duration-300 group-hover:-translate-y-0.5 group-focus-visible:-translate-y-0.5">
              <EngineMark lit />
            </span>
          </button>
        </li>
        {PLACES.map((p, i) => (
          <li key={p.name} className="flex-[66]">
            <button type="button" className={`${stop} w-full`} onClick={() => onGo(i)} aria-label={p.name} aria-current={at === i ? "step" : undefined}>
              <span className={label}>{p.name}</span>
              <span className={`block transition-transform duration-300 group-hover:-translate-y-1 group-focus-visible:-translate-y-1 ${at === i ? "-translate-y-0.5" : ""}`}>
                <CoachMark i={i} lit={i <= seen} now={at === i} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(8px,calc(env(safe-area-inset-bottom)-2px))] -z-10 h-px bg-gradient-to-r from-transparent via-cream/70 to-transparent" />
    </nav>
  );
}
