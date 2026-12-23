/** The Home widget: a still picture of the tower's roof and its glowing core. It moves and asks for nothing. */
export function BaseTile() {
  return (
    <svg className="base-tile" viewBox="0 0 160 92" role="img" aria-label="The tower's roof and its glowing core">
      <defs>
        <linearGradient id="base-tile-sky" x2="0" y2="1">
          <stop stopColor="#141c3d" />
          <stop offset=".6" stopColor="#5b4a7a" />
          <stop offset="1" stopColor="#e08a72" />
        </linearGradient>
        <radialGradient id="base-tile-glow">
          <stop stopColor="#ffb070" stopOpacity=".75" />
          <stop offset="1" stopColor="#ff5a5f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="base-tile-core" cx=".36" cy=".3" r=".75">
          <stop stopColor="#fffdd8" />
          <stop offset=".35" stopColor="#ffd05a" />
          <stop offset=".8" stopColor="#ff6a2a" />
          <stop offset="1" stopColor="#d03227" />
        </radialGradient>
      </defs>
      <rect width="160" height="92" rx="10" fill="url(#base-tile-sky)" />
      <g fill="#fff4d4">
        <circle cx="14" cy="13" r=".8" />
        <circle cx="40" cy="8" r=".6" />
        <circle cx="87" cy="10" r=".8" />
        <circle cx="148" cy="16" r=".7" />
        <circle cx="136" cy="7" r=".5" />
      </g>
      <path d="M0 70H7V62H13V73H19V66H24V92H0ZM160 66H154V59H148V71H142V64H136V92H160Z" fill="#231f3b" />

      {/* the roof: gatehouse, transformer house with its mast, dish */}
      <g fill="none" stroke="#a5abc4" strokeWidth="1">
        <path d="M76 34V14M71 20H81M73 14H79" />
        <path d="M112 34L118 22L124 34M114.6 29H121.4" />
      </g>
      <path d="M106 11Q109 23 118 22Q127 21 128 9Z" fill="#505e74" stroke="#dfae71" strokeWidth=".9" transform="rotate(-12 118 22)" />
      <circle cx="76" cy="13" r="1.6" fill="#ff6f7d" />
      <path d="M36 34V25L44 20L52 25V34Z" fill="#3a405b" />
      <path d="M34 26L44 19L54 26" fill="none" stroke="#c18a54" strokeWidth="1.6" />
      <rect x="41.5" y="26" width="5" height="8" rx="1" fill="#ffd28b" />
      <rect x="66" y="26" width="20" height="8" rx="1" fill="#3a405b" />
      <rect x="69" y="28" width="3" height="3" fill="#ffd28b" />
      <rect x="80" y="28" width="3" height="3" fill="#ffd28b" />

      {/* the core's floor, and the top of the next one */}
      <rect x="28" y="34" width="104" height="58" fill="#20243a" />
      <rect x="26" y="33" width="108" height="3.5" rx="1" fill="#7a809c" />
      <rect x="32" y="39" width="96" height="43" rx="2" fill="#141a31" />
      <circle cx="80" cy="60" r="34" fill="url(#base-tile-glow)" />
      <g fill="#303651">
        <rect x="37" y="46" width="17" height="11" rx="1.5" />
        <rect x="106" y="46" width="17" height="11" rx="1.5" />
        <rect x="32" y="76" width="96" height="6" />
      </g>
      <g fill="none" strokeWidth="1.4" strokeLinecap="round">
        <path d="M40 50H49M40 53H46" stroke="#53d5c6" />
        <path d="M109 50H118M109 53H121" stroke="#c9a7ff" />
      </g>
      <g fill="none" stroke="#ffc1c6" strokeWidth="1">
        <ellipse cx="80" cy="60" rx="19" ry="7" transform="rotate(-28 80 60)" />
        <ellipse cx="80" cy="60" rx="19" ry="7" transform="rotate(32 80 60)" />
      </g>
      <circle cx="80" cy="60" r="9.5" fill="url(#base-tile-core)" />
      <rect x="26" y="82" width="108" height="3" fill="#7a809c" />
      <g fill="#ffd28b">
        <rect x="36" y="87" width="12" height="5" />
        <rect x="74" y="87" width="12" height="5" />
        <rect x="112" y="87" width="12" height="5" />
      </g>
    </svg>
  );
}
