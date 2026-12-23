import gsap from "gsap";
import { useEffect, useMemo, useRef, type ElementType } from "react";

interface Props {
  as?: ElementType;
  text: string;
  /** Lines to break at on wide screens. Falls back to natural wrapping. */
  lines?: string[];
  show: boolean;
  delay?: number;
  by?: "letter" | "word";
  className?: string;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Words that condense out of steam, and blow away again when their moment passes. */
export function SteamText({ as: Tag = "p", text, lines, show, delay = 0, by = "letter", className = "" }: Props) {
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(false);
  const rows = useMemo(() => (lines ?? [text]).map((l) => l.split(" ")), [lines, text]);

  useEffect(() => {
    const bits = ref.current?.querySelectorAll<HTMLElement>("[data-bit]");
    if (!bits?.length) return;
    if (show) {
      shown.current = true;
      if (still()) {
        gsap.to(bits, { opacity: 1, duration: 0.5, delay, overwrite: true });
        return;
      }
      gsap.fromTo(
        bits,
        { opacity: 0, filter: "blur(16px)", y: 22, scale: 1.3 },
        {
          opacity: 1, filter: "blur(0px)", y: 0, scale: 1, duration: 1.5, ease: "power3.out", delay, overwrite: true,
          stagger: { amount: by === "letter" ? 0.75 : 0.5, from: "random" }, clearProps: "filter,transform",
        },
      );
    } else if (shown.current) {
      shown.current = false;
      if (still()) {
        gsap.to(bits, { opacity: 0, duration: 0.3, overwrite: true });
        return;
      }
      gsap.to(bits, {
        opacity: 0, filter: "blur(14px)", y: -26, x: () => gsap.utils.random(6, 34), duration: 0.7, ease: "power2.in", overwrite: true,
        stagger: { amount: 0.22, from: "random" },
      });
    }
  }, [show, delay, by]);

  return (
    <Tag ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {rows.map((words, r) => (
          <span key={r} className={lines ? "md:block short:block" : ""}>
            {words.map((w, i) => (
              <span key={i}>
                <span className="inline-block whitespace-nowrap">
                  {by === "word" ? (
                    <span data-bit className="inline-block opacity-0">
                      {w}
                    </span>
                  ) : (
                    [...w].map((c, j) => (
                      <span key={j} data-bit className="inline-block opacity-0">
                        {c}
                      </span>
                    ))
                  )}
                </span>{" "}
              </span>
            ))}
          </span>
        ))}
      </span>
    </Tag>
  );
}
