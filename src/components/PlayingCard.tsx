import { useId } from 'react';
import { isRed, rankLabel, suitGlyph } from '../engine/hand';
import type { Card } from '../engine/types';

interface Props {
  card: Card;
  width: number;
  faceDown?: boolean;
  delayMs?: number;
  ring?: boolean;
  wiggle?: boolean;
  dim?: boolean;
  animate?: boolean;
}

/** Ivory SVG card with large corner indices readable at arm's length. */
export function PlayingCard({ card, width, faceDown = false, delayMs = 0, ring = false, wiggle = false, dim = false, animate = true }: Props) {
  const h = Math.round(width * 1.4);
  return (
    <div
      className={`${animate ? 'deal-in' : ''} ${ring ? 'upcard-ring' : ''}`}
      style={{ width, height: h, animationDelay: `${delayMs}ms`, opacity: dim ? 0.55 : 1, transition: 'opacity 200ms' }}
    >
      <div className={`flip-wrap h-full w-full ${wiggle ? 'peek-wiggle' : ''}`}>
        <div className={`flip-inner ${faceDown ? 'face-down' : ''}`}>
          <div className="flip-face" aria-hidden={faceDown}>
            <CardFace card={card} />
          </div>
          <div className="flip-face flip-back" aria-hidden={!faceDown}>
            <CardBack />
          </div>
        </div>
      </div>
    </div>
  );
}

function CardFace({ card }: { card: Card }) {
  const red = isRed(card.suit);
  const color = red ? '#b4232f' : '#141414';
  const r = rankLabel(card.rank);
  const s = suitGlyph(card.suit);
  const ten = r === '10';
  const face = card.rank >= 11;
  return (
    <svg viewBox="0 0 100 140" width="100%" height="100%" aria-label={`${r}${s}`} role="img">
      <rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="#FAF8F2" stroke="#cfc7b4" strokeWidth="1.5" />
      <text x={ten ? 5 : 9} y="34" fontSize={ten ? 31 : 36} fontWeight="800" fill={color} letterSpacing={ten ? -3 : 0} fontFamily="-apple-system, Helvetica, Arial, sans-serif">
        {r}
      </text>
      <text x="9" y="62" fontSize="28" fill={color}>
        {s}
      </text>
      {face ? (
        <>
          <rect x="30" y="44" width="56" height="78" rx="6" fill="none" stroke="#C9A44C" strokeWidth="2" />
          <text x="58" y="98" textAnchor="middle" fontSize="44" fontWeight="700" fill={color} fontFamily="Didot, 'Bodoni 72', Georgia, serif">
            {r}
          </text>
          <text x="58" y="117" textAnchor="middle" fontSize="16" fill={color}>
            {s}
          </text>
        </>
      ) : (
        <text x="60" y="112" textAnchor="middle" fontSize={card.rank === 1 ? 64 : 52} fill={color}>
          {s}
        </text>
      )}
    </svg>
  );
}

function CardBack() {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 140" width="100%" height="100%" aria-label="face-down card" role="img">
      <defs>
        <pattern id={`p${id}`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="#7a1424" />
          <rect width="5" height="5" fill="#8c1a2c" />
        </pattern>
      </defs>
      <rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="#FAF8F2" stroke="#cfc7b4" strokeWidth="1.5" />
      <rect x="7" y="7" width="86" height="126" rx="6" fill={`url(#p${id})`} stroke="#C9A44C" strokeWidth="2" />
      <circle cx="50" cy="70" r="15" fill="#7a1424" stroke="#C9A44C" strokeWidth="2" />
      <text x="50" y="76" textAnchor="middle" fontSize="16" fontWeight="700" fill="#C9A44C" fontFamily="Georgia, serif">
        21
      </text>
    </svg>
  );
}
