import gsap from "gsap";
import { useRef, type ReactNode, type Ref } from "react";

interface Props {
  label: string;
  onUse: () => void;
  onEager?: (v: number) => void;
}

/** A pasteboard ticket. Lean on it and the stub loosens; press it and it tears. */
export function Ticket({ label, onUse, onEager }: Props) {
  const stub = useRef<HTMLSpanElement>(null);
  const used = useRef(false);
  const use = () => {
    if (used.current) return;
    used.current = true;
    onUse();
    gsap
      .timeline({ onComplete: () => void (used.current = false) })
      .to(stub.current, { x: 46, y: 26, rotate: 24, opacity: 0, duration: 0.75, ease: "power2.in" })
      .set(stub.current, { clearProps: "all", delay: 1.6 });
  };
  return (
    <button
      type="button"
      onClick={use}
      onPointerEnter={() => onEager?.(1)}
      onPointerLeave={() => onEager?.(0)}
      onFocus={() => onEager?.(1)}
      onBlur={() => onEager?.(0)}
      className="ticket group pointer-events-auto relative inline-flex h-[66px] cursor-pointer select-none items-stretch font-display text-night outline-none"
    >
      <span className="ticket-body flex items-center pl-8 pr-7 text-[1.22rem] tracking-[0.05em] transition-transform duration-500 ease-out group-hover:-translate-x-0.5 group-hover:-rotate-1">{label}</span>
      <span ref={stub} className="block">
        <span className="ticket-stub flex h-full w-[62px] items-center justify-center transition-transform duration-500 ease-out group-hover:translate-x-1.5 group-hover:rotate-6 group-focus-visible:translate-x-1.5 group-focus-visible:rotate-6">
          <svg viewBox="0 0 30 30" className="h-7 w-7" aria-hidden="true">
            <g fill="none" stroke="#13224a" strokeWidth="1.4">
              <circle cx="15" cy="15" r="12.6" />
              <circle cx="15" cy="15" r="4.2" />
              <path d="M15 2.4v8.4M15 19.2v8.4M2.4 15h8.4M19.2 15h8.4M6.1 6.1l6 6M17.9 17.9l6 6M23.9 6.1l-6 6M12.1 17.9l-6 6" />
            </g>
          </svg>
        </span>
      </span>
    </button>
  );
}

/** An enamel station sign, for doors and ways back. */
export function Enamel({ children, onClick, className = "", ref }: { children: ReactNode; onClick: () => void; className?: string; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button ref={ref} type="button" onClick={onClick} className={`enamel pointer-events-auto cursor-pointer whitespace-nowrap px-6 font-display text-[1.12rem] leading-none text-cream outline-none ${className}`}>
      {children}
    </button>
  );
}
