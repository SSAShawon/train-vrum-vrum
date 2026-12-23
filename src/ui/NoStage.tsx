import { FINALE, OPENING, PLACES } from "../journey/story";
import { CoachMark, EngineMark } from "./TrainMark";

/** For browsers that cannot draw the world: the same journey, told in words. */
export function NoStage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(120%_70%_at_50%_0%,#1c3d74,#0b1430_60%)] px-[7vw] py-[10vh] text-cream">
      <h1 className="max-w-[12ch] font-display text-[clamp(2.6rem,8vw,5.6rem)] leading-none">{OPENING.title}</h1>
      <p className="mt-5 max-w-[36ch] text-[1.3rem]">{OPENING.line}</p>
      <div className="mt-14 flex max-w-[640px] items-end border-b border-cream/50">
        <div className="flex-[104]"><EngineMark /></div>
        {PLACES.map((p, i) => (
          <div key={p.name} className="flex-[66]"><CoachMark i={i} lit /></div>
        ))}
      </div>
      <ol className="mt-14 space-y-12">
        {PLACES.map((p) => (
          <li key={p.name}>
            <h2 className="font-display text-[clamp(1.9rem,4.6vw,3.2rem)] leading-tight">{p.name}</h2>
            <p className="mt-1 max-w-[44ch] text-[1.2rem]">{p.line}</p>
          </li>
        ))}
      </ol>
      <p className="mt-20 max-w-[16ch] font-display text-[clamp(1.9rem,4.6vw,3.2rem)] leading-tight">{FINALE.title}</p>
      <p className="mt-10 max-w-[48ch] text-[1.05rem] text-cream/80">This browser can't draw the 3D railway. Turn on hardware acceleration, or open the page in a recent browser, to ride the train itself.</p>
    </main>
  );
}
