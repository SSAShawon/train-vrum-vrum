import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { CoachMark, EngineMark } from "./TrainMark";

/** While the worlds are built, lamps come on along the train one coach at a time. */
export function Boarding({ progress, done }: { progress: number; done: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const train = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const film = gsap
      .timeline({ onComplete: () => setGone(true) })
      .to(train.current, { x: "-120vw", duration: calm ? 0.01 : 1.7, ease: "power2.in" }, 0.15)
      .to(root.current, { opacity: 0, duration: calm ? 0.3 : 1.5, ease: "power1.inOut" }, calm ? 0 : 0.75);
    return () => void film.kill();
  }, [done]);

  if (gone) return null;
  const lamps = Math.floor(progress * 7.01);
  return (
    <div ref={root} role="status" aria-label="Preparing the train" className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-[radial-gradient(120%_90%_at_50%_30%,#16305e,#0b1430_62%)]">
      <div className="w-[min(86vw,620px)]">
        <div ref={train} className="flex items-end">
          <div className="flex-[104]">
            <EngineMark lit={lamps > 0} />
          </div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex-[66]">
              <CoachMark i={i} lit={lamps > i + 1} now={false} />
            </div>
          ))}
        </div>
        <div className="mt-px h-px w-full bg-cream/45" />
        <p className="mt-5 text-center text-[1.1rem] text-cream/85">Lighting the lamps</p>
      </div>
    </div>
  );
}
