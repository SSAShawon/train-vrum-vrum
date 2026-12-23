import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { LENGTH, STOPS } from "./journey/shots";
import { Stage } from "./journey/stage";
import { FINALE, OPENING, PLACES } from "./journey/story";
import { hasSpot, hasWorld, loadJournal, saveJournal, spotId, totalSpots, worldsReached, type Journal } from "./journey/journal";
import { Boarding } from "./ui/Boarding";
import { Passport, PassportButton } from "./ui/Passport";
import { SteamText } from "./ui/SteamText";
import { Enamel, Ticket } from "./ui/Ticket";
import { TrainNav } from "./ui/TrainNav";
import { NoStage } from "./ui/NoStage";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

const FIRST_LIGHT = 2.75;
const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollFor = (beat: number) => (beat / LENGTH) * (document.documentElement.scrollHeight - window.innerHeight);

/** Which coach the film is dwelling on, from the scroll position. */
const stopAt = (beat: number) => STOPS.findIndex((s) => beat > s.from + 0.2 && beat < s.to);
const lastSeen = (beat: number) => STOPS.filter((s) => beat > s.from).length - 1;

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const track = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const door = useRef<HTMLDivElement>(null);
  const pins = useRef<(HTMLButtonElement | null)[]>([]);
  const wayIn = useRef<HTMLButtonElement>(null);
  const wayOut = useRef<HTMLButtonElement>(null);
  const passportBtn = useRef<HTMLButtonElement>(null);

  const [journal, setJournal] = useState<Journal>(() => loadJournal());
  const journalRef = useRef(journal);
  const savedAt = useRef({ beat: journal.beat, at: 0 });
  const [passportOpen, setPassportOpen] = useState(false);

  const updateJournal = useCallback((fn: (j: Journal) => Journal) => {
    const next = fn(journalRef.current);
    journalRef.current = next;
    setJournal(next);
    saveJournal(next);
  }, []);

  const [built, setBuilt] = useState(0);
  const [aboard, setAboard] = useState(false);
  const [broken, setBroken] = useState(false);
  const [opening, setOpening] = useState(true);
  const [stop, setStop] = useState(-1);
  const [seen, setSeen] = useState(-1);
  const [end, setEnd] = useState(false);
  const [tour, setTour] = useState(-1);
  const [arrived, setArrived] = useState(false);
  const [spot, setSpot] = useState(-1);
  const [sound, setSound] = useState(false);
  const [hint, setHint] = useState(false);
  const live = useRef({ tour: -1, stop: -1, busy: false, passport: false });

  /* ------------------------------------------------------------------ setup */
  useEffect(() => {
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    let s: Stage;
    try {
      s = new Stage(canvas.current!);
    } catch {
      setBroken(true);
      return;
    }
    stage.current = s;
    s.calm = quiet();
    let trigger: gsap.core.Tween | undefined;
    let gone = false;
    let recovering = false;
    const recover = () => {
      if (recovering) return;
      recovering = true;
      window.setTimeout(() => window.location.reload(), 700);
    };
    s.onLost = recover;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      recover();
    };
    canvas.current?.addEventListener("webglcontextlost", onContextLost);

    const onResize = () => s.resize();
    const point = { x: 0, y: 0 };
    s.onFrame = () => {
      const { tour: t, stop: at } = live.current;
      if (door.current && at >= 0 && t < 0 && s.doorPoint(at, point))
        door.current.style.transform = `translate3d(${Math.round(point.x)}px, ${Math.round(Math.min(point.y, window.innerHeight - 150))}px, 0)`;
      if (t >= 0)
        s.spots().forEach((p, i) => {
          const el = pins.current[i];
          if (!el) return;
          const seenNow = s.project(p, point);
          el.style.visibility = seenNow ? "visible" : "hidden";
          if (!seenNow) return;
          el.style.transform = `translate3d(${Math.round(point.x)}px, ${Math.round(point.y)}px, 0)`;
          el.dataset.flip = String(point.x > window.innerWidth * 0.7);
        });
    };

    void (async () => {
      await Promise.race([
        Promise.all([document.fonts.load("80px Forum"), document.fonts.load("400 18px 'Alegreya Sans'")]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
      await s.build((done, of) => !gone && setBuilt(done / of));
      if (gone) return;
      window.addEventListener("resize", onResize);
      trigger = gsap.to(s, {
        beat: LENGTH,
        ease: "none",
        scrollTrigger: {
          trigger: track.current,
          start: "top top",
          end: "bottom bottom",
          scrub: s.calm ? 0.3 : 1.15,
        },
        onUpdate: () => {
          const b = s.beat;
          live.current.stop = stopAt(b);
          setStop(live.current.stop);
          setSeen(lastSeen(b));
          setOpening(b < 0.3);
          setEnd(b > LENGTH - 0.75);
          const now = performance.now();
          if (Math.abs(b - savedAt.current.beat) > 0.25 || now - savedAt.current.at > 2000) {
            savedAt.current = { beat: b, at: now };
            const worlds = worldsReached(b);
            updateJournal((j) => ({
              ...j,
              beat: b,
              maxBeat: Math.max(j.maxBeat, b),
              worlds: [...new Set([...j.worlds, ...worlds])],
            }));
          }
        },
      });
      s.run();
      if (import.meta.env.DEV) (window as unknown as { __stage: Stage }).__stage = s;
      setAboard(true);
      gsap.to(s, { intro: 1, duration: s.calm ? 0.01 : 7.5, delay: 0.3, ease: "power1.out" });
    })();

    return () => {
      gone = true;
      canvas.current?.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("resize", onResize);
      trigger?.scrollTrigger?.kill();
      trigger?.kill();
      s.dispose();
      stage.current = null;
    };
  }, []);

  /* ----------------------------------------------------------------- travel */
  const ride = useCallback((beat: number, seconds: number) => {
    const s = stage.current;
    if (!s) return;
    gsap.killTweensOf(window);
    gsap.to(window, { scrollTo: { y: scrollFor(beat), autoKill: true }, duration: s.calm ? 0.01 : seconds, ease: "sine.inOut" });
  }, []);

  const start = useCallback(() => {
    const s = stage.current;
    if (!s) return;
    updateJournal((j) => ({ ...j, beat: 0 }));
    s.cleared = true;
    s.whistle();
    gsap.delayedCall(s.calm ? 0 : 1.1, () => ride(FIRST_LIGHT, 8));
    gsap.delayedCall(9.6, () => setHint(s.beat < FIRST_LIGHT + 0.4));
  }, [ride, updateJournal]);

  const resume = useCallback(() => {
    const s = stage.current;
    if (!s || journalRef.current.beat <= 0.5) return;
    s.cleared = true;
    ride(journalRef.current.beat, 2.6);
  }, [ride]);

  const visit = useCallback(
    (i: number) => {
      const s = stage.current;
      if (!s || live.current.tour >= 0) return;
      const to = i < 0 ? 0 : STOPS[i].at;
      ride(to, Math.min(7, 1.6 + Math.abs(to - s.beat) * 0.42));
    },
    [ride],
  );

  const enter = useCallback((i: number) => {
    const s = stage.current;
    if (!s || live.current.busy) return;
    const film = s.enter(i);
    if (!film) return;
    if (!hasWorld(journalRef.current, i)) updateJournal((j) => ({ ...j, worlds: [...j.worlds, i] }));
    live.current.tour = i;
    live.current.busy = true;
    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.touchAction = "none";
    setTour(i);
    setSpot(-1);
    film.eventCallback("onComplete", () => {
      live.current.busy = false;
    });
    gsap.delayedCall(s.calm ? 0.7 : 2.4, () => setArrived(true));
  }, []);

  const leave = useCallback(() => {
    const s = stage.current;
    if (!s || live.current.busy) return;
    const film = s.leave();
    if (!film) return;
    live.current.busy = true;
    setArrived(false);
    setSpot(-1);
    film.eventCallback("onComplete", () => {
      live.current.busy = false;
      live.current.tour = -1;
      document.documentElement.style.overflow = "";
      document.documentElement.style.touchAction = "";
      setTour(-1);
      requestAnimationFrame(() => wayIn.current?.focus({ preventScroll: true }));
    });
  }, []);

  // Keep the keyboard with the traveller: inside a world, the way out is in hand.
  useEffect(() => {
    if (arrived) wayOut.current?.focus({ preventScroll: true });
  }, [arrived]);

  /* ------------------------------------------------- pointer, keys, dragging */
  useEffect(() => {
    live.current.passport = passportOpen;
  }, [passportOpen]);

  useEffect(() => {
    if (!aboard) return;
    const s = stage.current!;
    const onUi = (e: Event) => (e.target as HTMLElement).closest?.("button, a, nav, [role=dialog]") !== null;
    const drag = { on: false, x: 0, y: 0, yaw: 0, pitch: 0, far: 0 };
    let over = -1;

    const move = (e: PointerEvent) => {
      if (live.current.passport) return;
      if (e.pointerType === "mouse") s.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      if (s.tour) {
        if (!drag.on) return;
        const k = 60 / Math.min(window.innerWidth, 1100);
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        drag.far = Math.max(drag.far, Math.hypot(dx, dy));
        s.tour.toYaw = gsap.utils.clamp(-46, 46, drag.yaw + dx * k);
        s.tour.toPitch = gsap.utils.clamp(-13, 17, drag.pitch + dy * k);
        return;
      }
      const hit = onUi(e) ? -1 : s.pick(e.clientX, e.clientY);
      if (hit !== over) {
        over = hit;
        s.train.coaches.forEach((c, i) => (c.ajar = i === hit && i === live.current.stop ? 0.16 : 0));
        document.documentElement.style.cursor = hit >= 0 ? "pointer" : "";
      }
    };
    const down = (e: PointerEvent) => {
      if (live.current.passport || !s.tour || onUi(e)) return;
      Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, yaw: s.tour.toYaw, pitch: s.tour.toPitch, far: 0 });
      document.documentElement.style.cursor = "grabbing";
    };
    const up = () => {
      drag.on = false;
      document.documentElement.style.cursor = s.tour ? "grab" : "";
    };
    const click = (e: MouseEvent) => {
      if (live.current.passport || onUi(e) || s.tour) return;
      const hit = s.pick(e.clientX, e.clientY);
      if (hit < 0 || s.beat < 0.3) return;
      if (hit === live.current.stop) enter(hit);
      else visit(hit);
    };
    const key = (e: KeyboardEvent) => {
      if (live.current.passport) return;
      if (!s.tour && (e.key === "p" || e.key === "P")) {
        setPassportOpen(true);
        return;
      }
      if (s.tour) {
        if (e.key === "Escape") leave();
        if (e.key === "ArrowLeft") s.tour.toYaw = Math.min(46, s.tour.toYaw + 9);
        if (e.key === "ArrowRight") s.tour.toYaw = Math.max(-46, s.tour.toYaw - 9);
        return;
      }
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const line = [0, ...STOPS.map((p) => p.at), LENGTH];
      const next = e.key === "ArrowRight" ? line.find((b) => b > s.beat + 0.3) : line.filter((b) => b < s.beat - 0.3).pop();
      if (next !== undefined) ride(next, Math.min(6, 1.6 + Math.abs(next - s.beat) * 0.6));
    };
    // Scrolling on is always a way out of a world.
    let pull = 0;
    const wheel = (e: WheelEvent) => {
      if (!s.tour || live.current.busy) return;
      pull += Math.abs(e.deltaY);
      if (pull > 260) {
        pull = 0;
        leave();
      }
    };
    const moved = () => setHint(false);

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("click", click);
    window.addEventListener("keydown", key);
    window.addEventListener("wheel", wheel, { passive: true });
    window.addEventListener("wheel", moved, { passive: true });
    window.addEventListener("touchmove", moved, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("click", click);
      window.removeEventListener("keydown", key);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("wheel", moved);
      window.removeEventListener("touchmove", moved);
      document.documentElement.style.cursor = "";
    };
  }, [aboard, enter, leave, ride, visit]);

  if (broken) return <NoStage />;

  const place = tour >= 0 ? PLACES[tour] : null;
  const caption = tour < 0 ? stop : -1;

  return (
    <>
      <canvas ref={canvas} className={`fixed inset-0 h-full w-full ${tour >= 0 ? "touch-none" : ""}`} aria-hidden="true" />
      <main ref={track} style={{ height: `${(LENGTH + 1) * 100}vh` }} className="relative">
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {/* Opening */}
          <section aria-label="Opening" className="absolute isolate left-[6vw] right-[6vw] top-[8.5vh] md:right-auto md:top-[9vh] short:right-auto short:top-[6vh]">
            <span className="dusk" data-on={aboard && opening} />
            <SteamText
              as="h1" text={OPENING.title} lines={["THE WORLD IS", "BIGGER THAN", "YOU IMAGINE."]} show={aboard && opening} delay={1.5}
              className="sky-text font-display text-[clamp(2.35rem,9.6vw,3.6rem)] leading-[1.02] md:text-[clamp(1.8rem,min(5.5vw,9.4vh),6.2rem)] short:text-[clamp(1.6rem,9.4vh,3rem)]"
            />
            <SteamText
              text={OPENING.line} show={aboard && opening} delay={2.5} by="word"
              className="sky-text mt-4 max-w-[34ch] text-balance text-[1.15rem] leading-snug md:text-[1.32rem] short:mt-2 short:text-[1rem]"
            />
            <div inert={!(aboard && opening)} className={`mt-7 transition-opacity short:mt-3 ${aboard && opening ? "opacity-100 delay-[3200ms] duration-1000" : "opacity-0 duration-500"}`}>
              <Ticket label={OPENING.start} onUse={start} onEager={(v) => stage.current && (stage.current.eager = v)} />
            </div>
            {journal.beat > 0.5 && journal.beat < LENGTH - 0.75 && (
              <div inert={!(aboard && opening)} className={`mt-4 transition-opacity ${aboard && opening ? "opacity-100 delay-[3500ms] duration-1000" : "opacity-0 duration-500"}`}>
                <Enamel onClick={resume}>Continue the journey</Enamel>
              </div>
            )}
          </section>

          {/* One caption for each coach, set in the sky above it */}
          {PLACES.map((p, i) => (
            <section
              key={p.name} aria-label={p.name}
              className={`absolute isolate left-[6vw] right-[6vw] top-[10vh] md:top-[8.5vh] ${p.side === "right" ? "md:left-auto md:text-right" : "md:right-auto"}`}
            >
              <span className="dusk" data-on={caption === i} style={{ "--dusk": p.dusk } as CSSProperties} />
              <SteamText as="h2" text={p.name} show={caption === i} className="sky-text font-display text-[clamp(2.4rem,10vw,3.4rem)] leading-[1.02] md:text-[clamp(1.9rem,min(5.4vw,10vh),6rem)] short:text-[clamp(1.7rem,10vh,3rem)]" />
              <SteamText
                text={p.line} show={caption === i} delay={0.45} by="word"
                className={`sky-text mt-3 max-w-[32ch] text-balance text-[1.15rem] leading-snug md:text-[1.35rem] short:mt-1 short:text-[1rem] ${p.side === "right" ? "md:ml-auto" : ""}`}
              />
            </section>
          ))}

          {/* The way in, fixed to the coach door */}
          <div ref={door} inert={caption < 0} className={`absolute left-0 top-0 transition-opacity duration-500 ${caption >= 0 ? "opacity-100 delay-500" : "opacity-0"}`}>
            <Enamel ref={wayIn} className="-translate-x-1/2" onClick={() => live.current.stop >= 0 && enter(live.current.stop)}>
              Step inside
            </Enamel>
          </div>

          {/* Inside a world */}
          {place && (
            <section aria-label={`Exploring ${place.name}`} className={`absolute inset-0 transition-opacity duration-700 ${arrived ? "opacity-100" : "opacity-0"}`} inert={!arrived}>
              {place.spots.map((sp, i) => (
                <button
                  key={sp.name} type="button" ref={(el) => void (pins.current[i] = el)}
                  onClick={() => {
                    setSpot(i === spot ? -1 : i);
                    if (i !== spot && tour >= 0 && !hasSpot(journalRef.current, tour, i)) {
                      const id = spotId(tour, i);
                      updateJournal((j) => (j.spots.includes(id) ? j : { ...j, spots: [...j.spots, id] }));
                    }
                  }}
                  aria-pressed={spot === i}
                  className="group pointer-events-auto invisible absolute left-0 top-0 cursor-pointer outline-none"
                >
                  <span className="flex -translate-x-[22px] -translate-y-1/2 items-center gap-1 group-data-[flip=true]:-translate-x-[calc(100%-22px)] group-data-[flip=true]:flex-row-reverse">
                    <span className="relative grid h-11 w-11 shrink-0 place-items-center">
                      <span className={`beacon relative block h-3.5 w-3.5 rounded-full shadow-[0_0_18px_5px_rgba(255,190,98,.6)] transition-transform duration-300 group-hover:scale-150 group-focus-visible:scale-150 ${spot === i ? "scale-150 bg-cream" : "bg-amber"}`} />
                    </span>
                    <span className="whitespace-nowrap rounded-[3px] bg-night/70 px-2.5 py-1 text-[1.02rem] leading-tight text-cream transition-colors group-hover:bg-night group-focus-visible:bg-night">{sp.name}</span>
                  </span>
                </button>
              ))}
              <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-6 bg-gradient-to-t from-night/85 via-night/40 to-transparent px-[6vw] pb-[max(26px,env(safe-area-inset-bottom))] pt-24 text-center short:gap-2 short:pb-3 short:pt-10">
                <div className="grid min-h-[3.4rem] place-items-center" aria-live="polite">
                  <SteamText
                    key={spot} text={spot < 0 ? "Drag to look around." : place.spots[spot].line} show={arrived} by="word"
                    className="sky-text max-w-[36ch] text-balance font-display text-[1.45rem] leading-tight md:text-[1.9rem] short:text-[1.3rem]"
                  />
                </div>
                <Enamel ref={wayOut} onClick={leave}>Back to the train</Enamel>
              </div>
            </section>
          )}

          {/* Terminus */}
          <section aria-label="The terminus" className="absolute isolate left-[6vw] right-[6vw] top-[8.5vh] md:right-auto md:top-[9vh] short:right-auto short:top-[6vh]">
            <span className="dusk" data-on={end} style={{ "--dusk": "52 34 88" } as CSSProperties} />
            <SteamText
              as="h2" text={FINALE.title} lines={["EVERY JOURNEY", "LEADS TO A NEW", "BEGINNING."]} show={end}
              className="sky-text font-display text-[clamp(2.35rem,9.6vw,3.6rem)] leading-[1.02] md:text-[clamp(1.8rem,min(4.6vw,8.6vh),5.4rem)] short:text-[clamp(1.6rem,9vh,3rem)]"
            />
            <div inert={!end} className={`mt-7 transition-opacity short:mt-3 ${end ? "opacity-100 delay-[1100ms] duration-1000" : "opacity-0 duration-300"}`}>
              <Ticket label={FINALE.again} onUse={() => ride(0, 9)} />
            </div>
          </section>
        </div>
      </main>

      <PassportButton
        show={aboard && tour < 0 && !passportOpen}
        found={journal.spots.length}
        total={totalSpots}
        buttonRef={passportBtn}
        onClick={() => setPassportOpen(true)}
      />
      <Passport
        journal={journal}
        show={passportOpen}
        onClose={() => {
          setPassportOpen(false);
          requestAnimationFrame(() => passportBtn.current?.focus({ preventScroll: true }));
        }}
        onVisit={visit}
      />

      <TrainNav show={aboard && !opening && tour < 0} at={end ? PLACES.length - 1 : stop} seen={seen} hint={hint} onGo={visit} />

      <button
        type="button" aria-pressed={sound} aria-label={sound ? "Turn sound off" : "Turn sound on"}
        onClick={() => stage.current && setSound(stage.current.sound.toggle())}
        className={`fixed right-[max(14px,2.4vw)] top-[max(14px,2.6vh)] z-30 grid h-12 w-12 cursor-pointer place-items-center rounded-full bg-night/55 text-cream transition duration-500 hover:bg-night focus-visible:outline-2 focus-visible:outline-amber ${aboard ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <svg viewBox="0 0 24 24" className={`h-6 w-6 origin-top transition-transform duration-300 ${sound ? "rotate-[14deg]" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v1.6M5.5 17h13c-1.4-1.5-1.9-3-1.9-6.2A4.6 4.6 0 0 0 12 5.6a4.6 4.6 0 0 0-4.6 5.2c0 3.2-.5 4.7-1.9 6.2z" fill={sound ? "currentColor" : "none"} />
          <path d="M10.4 19.6a1.7 1.7 0 0 0 3.2 0" />
          {!sound && <path d="M4 4l16 16" />}
        </svg>
      </button>

      <Boarding progress={built} done={aboard} />
    </>
  );
}
