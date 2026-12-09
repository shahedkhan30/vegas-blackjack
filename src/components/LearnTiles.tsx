import type { CheatCode, Lesson, LessonSection, Pic, PicPill, Tone } from '../strategy/lessons';

/**
 * "Learn the game" picture tiles: every tip is a white card with a little piece of felt on top that
 * shows the hand, and the rule plus its "because" underneath. Two tiles a row, three for "Never".
 */

const PILL_TONE: Record<Tone, string> = {
  red: 'bg-casino-red text-white',
  ink: 'bg-ink text-white',
  gold: 'bg-gold-soft text-ink',
  blue: 'bg-[#1d4ed8] text-white',
  grey: 'bg-[#d9d9d4] text-ink',
  felt: 'bg-felt text-white shadow-[inset_0_0_0_1px_rgba(232,193,90,0.6)]',
};

const CHIP_TONE: Record<Tone, string> = {
  red: 'bg-casino-red',
  ink: 'bg-ink',
  gold: 'bg-gold-ink',
  blue: 'bg-[#1d4ed8]',
  grey: 'bg-[#8a8a84]',
  felt: 'bg-felt',
};

/** One group of tiles under its colored label. */
export function TileSection({ section }: { section: LessonSection }) {
  const cols = section.cols ?? 2;
  const hero = cols === 1;
  return (
    <section className="mb-4">
      {section.label && (
        <div className="mb-2 flex min-w-0 items-center gap-2 px-1">
          <span className={`wide shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-black uppercase tracking-[0.08em] text-white ${CHIP_TONE[section.tone ?? 'felt']}`}>
            {section.label}
          </span>
          {section.sub && <span className="truncate text-[13px] font-semibold text-ink/55">{section.sub}</span>}
        </div>
      )}
      {section.note && <p className="-mt-1 mb-2 px-1 text-[12.5px] leading-snug text-ink/55">{section.note}</p>}
      <ul className={`grid gap-2 ${cols === 3 ? 'grid-cols-3' : cols === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {section.codes.map((c, i) => {
          // An odd tile out at the end of a two-column group takes the whole row.
          const span = c.wide || (cols === 2 && i === section.codes.length - 1 && section.codes.filter((x) => !x.wide).length % 2 === 1 && !hero);
          return (
            <li key={c.rule} className={span ? 'col-span-full' : ''}>
              <Tile lesson={c} hero={hero} wide={!!span && !hero} compact={cols === 3} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A tile: felt picture, then the rule in bold and why. */
export function Tile({ lesson, hero = false, wide = false, compact = false }: { lesson: Lesson | CheatCode; hero?: boolean; wide?: boolean; compact?: boolean }) {
  const pic = lesson.pic;
  const text = (
    <div className={`min-w-0 ${wide ? 'py-1 pr-1.5' : 'px-1.5'}`}>
      {hero && <div className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-gold-ink">The big secret</div>}
      {lesson.current && <div className="mb-1 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-gold-ink">You practice here</div>}
      <div className={`font-bold text-ink ${hero ? 'wide text-[19px] leading-[23px]' : compact ? 'text-[13px] leading-[16px]' : 'text-[14.5px] leading-[18px]'}`}>{lesson.rule}</div>
      <div className={`mt-1 text-ink/60 ${compact ? 'text-[11.5px] leading-[15px]' : 'text-[12.5px] leading-[16.5px]'}`}>{lesson.because}</div>
    </div>
  );
  if (wide) {
    return (
      <div className={`flex h-full items-center gap-3 rounded-[16px] bg-white p-1.5 ${lesson.current ? RING : ''}`} data-tile>
        {pic && (
          <div className="w-[44%] shrink-0">
            <Picture pic={pic} height={96} />
          </div>
        )}
        {text}
      </div>
    );
  }
  return (
    <div className={`flex h-full flex-col gap-2 rounded-[16px] bg-white p-1.5 ${compact ? 'pb-2.5' : 'pb-3'} ${lesson.current ? RING : ''}`} data-tile>
      {pic && <Picture pic={pic} height={hero ? 128 : compact ? 74 : 96} big={hero} />}
      {text}
    </div>
  );
}

/** The small felt picture. */
function Picture({ pic, height, big = false }: { pic: Pic; height: number; big?: boolean }) {
  const cardW = big ? 40 : 26;
  return (
    <div
      className={`felt relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-[11px] px-2 shadow-[inset_0_0_0_1.5px_rgba(232,193,90,0.45)] ${pic.no ? 'pt-4' : ''}`}
      style={{ height }}
      aria-hidden
    >
      {pic.no && (
        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-casino-red">
          <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
            <path d="M1.5 1.5l6 6M7.5 1.5l-6 6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
      )}
      {pic.vs && <Versus dealer={pic.vs[0]} you={pic.vs[1]} />}
      {pic.big && (
        // Long phrases ("8 or less") drop a size so they fit a 160px tile on a 360px phone.
        <div className={`wide whitespace-nowrap font-black leading-none text-gold-soft ${pic.big.length > 6 ? 'text-[21px]' : 'text-[26px]'}`}>{pic.big}</div>
      )}
      {pic.cards && (
        <div className="flex items-center gap-2">
          {big && <div className="mr-1 text-[10px] font-extrabold tracking-[0.16em] text-white/55">DEALER</div>}
          <div className="flex items-start gap-1">
            {pic.cards.map((c, i) =>
              c === '' ? (
                <span key={i} className="w-1.5" />
              ) : (
                <div key={i} className="flex flex-col items-center gap-0.5">
                  <MiniCard label={c} width={cardW} />
                  {pic.labels?.[i] && <span className="whitespace-nowrap text-[10.5px] font-extrabold text-gold-soft">{pic.labels[i]}</span>}
                </div>
              ),
            )}
          </div>
          {pic.eq && (
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-1.5">
                <span className={`font-black text-gold-soft ${big ? 'text-[22px]' : 'text-[15px]'}`}>=</span>
                {big ? (
                  <span className="wide text-[40px] font-black leading-none text-gold-soft">{pic.eq}</span>
                ) : (
                  <span className="wide rounded-full bg-gold-soft px-2 py-0.5 text-[15px] font-black text-ink">{pic.eq}</span>
                )}
              </div>
              {pic.eqSub && <span className="text-[11px] font-bold text-white/80">{pic.eqSub}</span>}
            </div>
          )}
        </div>
      )}
      {pic.print && <div className="wide whitespace-pre-line text-center text-[10px] font-black leading-[13px] tracking-[0.1em] text-gold-soft">{pic.print}</div>}
      {pic.lines && (
        <div className="flex flex-col gap-1.5">
          {pic.lines.map((l) => (
            <div key={l.text} className="flex items-center gap-1.5">
              <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${l.ok ? 'bg-emerald-500' : 'bg-casino-red'}`}>
                <svg width="8" height="8" viewBox="0 0 9 9" fill="none">
                  <path d={l.ok ? 'M1.5 4.8l2 2 4-4.6' : 'M1.8 1.8l5.4 5.4M7.2 1.8l-5.4 5.4'} stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={`wide whitespace-nowrap text-[11px] font-black tracking-[0.08em] ${l.ok ? 'text-gold-soft' : 'text-white/45 line-through'}`}>{l.text}</span>
            </div>
          ))}
        </div>
      )}
      {pic.chips && <ChipStackUp />}
      {pic.pills && <Pills pills={pic.pills} />}
    </div>
  );
}

function Pills({ pills }: { pills: PicPill[] }) {
  // Two pills side by side; HIT/STAND style pairs stack so each reads as a button.
  const stack = pills.length === 2 && pills.every((p) => p.label === 'HIT' || p.label === 'STAND');
  return (
    <div className={`flex max-w-full items-center justify-center gap-1 ${stack ? 'w-full flex-col px-2' : 'flex-wrap'}`}>
      {pills.map((p) => (
        <span
          key={p.label}
          className={`wide flex h-6 items-center justify-center whitespace-nowrap rounded-full px-3 text-[11px] font-black leading-none ${PILL_TONE[p.tone]} ${stack ? 'w-full' : pills.length === 1 ? 'min-w-[96px]' : ''}`}
        >
          {p.label}
        </span>
      ))}
    </div>
  );
}

/** DEALER shows | YOU have. */
function Versus({ dealer, you }: { dealer: string; you: string }) {
  return (
    <div className="flex items-stretch gap-2.5">
      <div className="flex flex-col items-center">
        <span className="text-[8.5px] font-extrabold tracking-[0.14em] text-white/55">DEALER</span>
        <span className="wide whitespace-nowrap text-[17px] font-black leading-[22px] text-white">{dealer}</span>
      </div>
      <div className="w-px bg-white/25" />
      <div className="flex flex-col items-center">
        <span className="text-[8.5px] font-extrabold tracking-[0.14em] text-white/55">YOU</span>
        <span className="wide whitespace-nowrap text-[17px] font-black leading-[22px] text-gold-soft">{you}</span>
      </div>
    </div>
  );
}

const RED = /[♥♦]/;

/** The table you practice on gets a gold outline. */
const RING = 'shadow-[inset_0_0_0_2px_#e8c15a]';

/** A tiny playing card: rank over suit. A label ending in '?' is face down. */
function MiniCard({ label, width }: { label: string; width: number }) {
  const h = Math.round(width * 1.38);
  if (label.endsWith('?')) {
    return (
      <div
        className="flex items-center justify-center rounded-[5px] bg-crimson shadow-[inset_0_0_0_2px_#faf8f2,inset_0_0_0_3px_#e8c15a,0_2px_3px_rgba(0,0,0,0.3)]"
        style={{ width, height: h }}
      >
        {label !== '?' && (
          <span className="wide font-black text-gold-soft" style={{ fontSize: Math.round(width * 0.36) }}>
            {label}
          </span>
        )}
      </div>
    );
  }
  const suit = label.slice(-1);
  const rank = label.slice(0, -1);
  const red = RED.test(suit);
  return (
    <div className="flex flex-col rounded-[4px] bg-ivory px-[3px] pt-[2px] shadow-[0_2px_3px_rgba(0,0,0,0.3)]" style={{ width, height: h }}>
      <span className={`font-black leading-none ${red ? 'text-casino-red' : 'text-ink'}`} style={{ fontSize: Math.round(width * (rank.length > 1 ? 0.44 : 0.5)) }}>
        {rank}
      </span>
      <span className={`leading-none ${red ? 'text-casino-red' : 'text-ink'}`} style={{ fontSize: Math.round(width * 0.42) }}>
        {suit}
      </span>
    </div>
  );
}

/** Four chips stacked, with an arrow up: betting more. */
function ChipStackUp() {
  const chips = ['bg-[#6b21a8] shadow-[inset_0_0_0_1.5px_#f3e8ff]', 'bg-[#e2558f] shadow-[inset_0_0_0_1.5px_#fff]', 'bg-[#1b1b1b] shadow-[inset_0_0_0_1.5px_#e9e4d6]', 'bg-[#1d4ed8] shadow-[inset_0_0_0_1.5px_#fff]'];
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex flex-col gap-0.5">
        {chips.map((c) => (
          <span key={c} className={`block h-2 w-7 rounded-full ${c}`} />
        ))}
      </div>
      <svg width="12" height="22" viewBox="0 0 12 22" fill="none">
        <path d="M6 21V2M1 7l5-5 5 5" stroke="#e8c15a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
