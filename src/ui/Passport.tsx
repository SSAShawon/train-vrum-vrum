import { useEffect, useRef, type Ref } from "react";
import { hasSpot, hasWorld, totalSpots, type Journal } from "../journey/journal";
import { PLACES } from "../journey/story";

interface Props {
  journal: Journal;
  show: boolean;
  onClose: () => void;
  onVisit: (world: number) => void;
}

/** A little enamel badge at the top left, beside the sound switch. */
export function PassportButton({ show, found, total, onClick, buttonRef }: { show: boolean; found: number; total: number; onClick: () => void; buttonRef?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={`Open traveller's passport, ${found} of ${total} sights discovered`}
      className={`fixed left-[max(14px,2.4vw)] top-[max(14px,2.6vh)] z-30 flex h-12 items-center gap-2.5 rounded-full bg-night/55 px-4 text-cream transition duration-500 hover:bg-night focus-visible:outline-2 focus-visible:outline-amber ${show ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-amber" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M5 3.5h11a2 2 0 0 1 2 2V21H7a2 2 0 0 1-2-2V3.5z" />
        <path d="M9 3.5V21M12 8h3M12 11h3" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[1.02rem] tracking-[0.03em]">Passport</span>
      <span className="rounded-full bg-cream/15 px-2 py-0.5 font-sans text-[0.78rem] tabular-nums text-amber">
        {found}/{total}
      </span>
    </button>
  );
}

/** The record of every world passed and every sight uncovered. */
export function Passport({ journal, show, onClose, onVisit }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  const found = journal.spots.length;
  const visited = journal.worlds.length;

  useEffect(() => {
    if (!show) return;
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "p" || e.key === "P") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [show, onClose]);

  if (!show) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Traveller's passport"
      className="fixed inset-0 z-40 flex items-center justify-center bg-night/75 px-[4vw] py-[5vh] backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="passport-sheet relative flex max-h-[88vh] w-[min(92vw,720px)] flex-col overflow-hidden rounded-[5px] border border-cream/35 bg-[linear-gradient(160deg,#132852,#0b1430_75%)] shadow-[0_28px_70px_rgba(2,5,18,.7)]">
        <div className="flex items-start justify-between gap-6 border-b border-cream/20 px-7 py-6 md:px-9">
          <div>
            <p className="text-[0.78rem] uppercase tracking-[0.24em] text-amber/90">The Great Faraway Railway</p>
            <h2 className="mt-1 font-display text-[clamp(1.9rem,4vw,2.7rem)] leading-none text-cream">Traveller's Passport</h2>
            <p className="mt-2 text-[1rem] text-cream/70">
              {visited} of {PLACES.length} worlds · {found} of {totalSpots} sights discovered
            </p>
          </div>
          <button
            ref={close}
            type="button"
            onClick={onClose}
            aria-label="Close passport"
            className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full border border-cream/30 text-cream/80 transition hover:border-amber hover:text-amber focus-visible:outline-2 focus-visible:outline-amber"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="h-[3px] w-full bg-cream/10">
          <div
            className="h-full bg-gradient-to-r from-gold to-amber transition-[width] duration-700"
            style={{ width: `${(found / totalSpots) * 100}%` }}
          />
        </div>

        <ol className="overflow-y-auto px-7 py-6 md:px-9">
          {PLACES.map((p, i) => {
            const stamped = hasWorld(journal, i);
            return (
              <li key={p.name} className="border-b border-cream/12 py-5 last:border-b-0">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <span className="mr-3 text-[0.82rem] tracking-[0.18em] text-amber/80">0{i + 1}</span>
                    <span className={`font-display text-[1.45rem] leading-tight ${stamped ? "text-cream" : "text-cream/45"}`}>
                      {p.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {stamped ? (
                      <button
                        type="button"
                        onClick={() => {
                          onVisit(i);
                          onClose();
                        }}
                        className="cursor-pointer rounded-[3px] border border-cream/25 px-3 py-1 text-[0.82rem] text-cream/75 transition hover:border-amber hover:text-amber focus-visible:outline-2 focus-visible:outline-amber"
                      >
                        Go to coach
                      </button>
                    ) : null}
                    <span className={`passport-stamp ${stamped ? "stamped" : ""}`} aria-hidden="true">
                      {stamped ? "VISITED" : "SEALED"}
                    </span>
                  </div>
                </div>
                <ul className="mt-3 space-y-2 pl-[2.2rem]">
                  {p.spots.map((sp, j) => {
                    const seen = hasSpot(journal, i, j);
                    return (
                      <li key={sp.name} className="text-[0.98rem] leading-snug">
                        {seen ? (
                          <>
                            <span className="text-amber">✦ {sp.name}</span>
                            <span className="block text-cream/70">{sp.line}</span>
                          </>
                        ) : (
                          <span className="text-cream/30">✧ Undiscovered sight</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>

        <p className="border-t border-cream/15 px-7 py-3 text-[0.82rem] text-cream/50 md:px-9">
          Your passport is kept on this browser. Press P any time to open it.
        </p>
      </div>
    </div>
  );
}
