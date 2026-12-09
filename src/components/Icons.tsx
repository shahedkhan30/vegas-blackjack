const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const IconClose = () => (
  <svg {...base} aria-hidden>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconLock = () => (
  <svg {...base} width={16} height={16} aria-hidden>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 018 0v4" />
  </svg>
);

/* ---- Light Vegas set: bolder strokes, rounded ends, sized for 40px round buttons and 44px pills. ---- */
const bold = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Double: a second chip stacked beside the first. */
export const IconDouble = ({ size = 18 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <circle cx="9" cy="12" r="6" />
    <path d="M14.5 6.4a6 6 0 1 1 0 11.2" />
    <path d="M9 9.5v5M6.5 12h5" />
  </svg>
);

/** Split: one hand becomes two. */
export const IconSplit = ({ size = 18 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <path d="M12 21v-7l-6-7M12 14l6-7" />
    <path d="M4 10V5h5M20 10V5h-5" />
  </svg>
);

/** Surrender: the white flag. */
export const IconSurrender = ({ size = 18 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <path d="M5 21V4" />
    <path d="M5 4h12l-2.5 4.5L17 13H5" />
  </svg>
);

/** Drill: a target, for practicing the hard spots. */
export const IconDrill = ({ size = 20 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="0.9" fill="currentColor" />
  </svg>
);

/** Scorecard: three rounded bars. */
export const IconStats = ({ size = 20 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <path d="M6 20v-6M12 20V5M18 20v-10" strokeWidth={3} />
  </svg>
);

/** Cheat sheet: the strategy chart. */
export const IconChart = ({ size = 20 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
    <path d="M3.5 9.5h17M9.5 3.5v17" />
  </svg>
);

/** Settings: two sliders. */
export const IconSliders = ({ size = 20 }: { size?: number }) => (
  <svg {...bold} width={size} height={size} aria-hidden>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2.2" />
    <circle cx="9" cy="17" r="2.2" />
  </svg>
);

export const IconMinus = () => (
  <svg {...bold} width={20} height={20} strokeWidth={2.8} aria-hidden>
    <path d="M6 12h12" />
  </svg>
);

export const IconPlus = () => (
  <svg {...bold} width={20} height={20} strokeWidth={2.8} aria-hidden>
    <path d="M12 6v12M6 12h12" />
  </svg>
);
