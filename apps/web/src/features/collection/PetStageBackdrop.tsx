/** Dezentes, fachliches SVG-Hintergrundmotiv je Pet (Bits, Graphen, Register, Stack, …). */
export function PetStageBackdrop({ petId, color }: { petId: string; color: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Sanfter Lichtkegel hinter dem Pet */}
      <div
        className="absolute inset-x-0 top-0 h-44 opacity-20 dark:opacity-25"
        style={{ background: `radial-gradient(65% 85% at 50% 25%, ${color}, transparent)` }}
      />
      <svg
        viewBox="0 0 400 220"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-[0.14] dark:opacity-[0.18]"
        style={{ color }}
      >
        <Motif petId={petId} />
      </svg>
    </div>
  );
}

function Motif({ petId }: { petId: string }) {
  switch (petId) {
    case 'bit':
      return (
        <g stroke="currentColor" strokeWidth="1.25">
          {/* Leiterbahnen + Bit-Impulse */}
          <path d="M24 58h58l14-18h46M258 40h46l14 18h58M32 164h64l18 16h44M242 180h44l18-16h64" />
          <path d="M62 110h24v-18h18v36h18v-18h20M258 110h20v18h18v-36h18v18h24" strokeDasharray="3 3" />
          <circle cx="96" cy="40" r="3" fill="currentColor" />
          <circle cx="304" cy="40" r="3" fill="currentColor" />
          <circle cx="114" cy="180" r="3" fill="currentColor" />
          <circle cx="286" cy="180" r="3" fill="currentColor" />
          <text x="38" y="44" fill="currentColor" stroke="none" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">0101</text>
          <text x="330" y="184" fill="currentColor" stroke="none" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">1010</text>
        </g>
      );

    case 'pixel':
      return (
        <g stroke="currentColor" strokeWidth="1.2">
          {/* Pixelraster & Shader-Rauten */}
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`l-${r}-${c}`} x={28 + c * 18} y={36 + r * 18} width="14" height="14" rx="2.5" />
            )),
          )}
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`r-${r}-${c}`} x={316 + c * 18} y={132 + r * 18} width="14" height="14" rx="2.5" />
            )),
          )}
          <polygon points="338,34 358,54 338,74 318,54" />
          <polygon points="64,142 84,162 64,182 44,162" />
        </g>
      );

    case 'knoten':
      return (
        <g stroke="currentColor" strokeWidth="1.35">
          {/* Graphknoten & Kanten */}
          <path d="M48 64L108 42L126 106L62 154ZM108 42L62 154" />
          <path d="M278 104L318 46L362 92L334 168L278 104ZM318 46L334 168" />
          {[
            [48, 64],
            [108, 42],
            [126, 106],
            [62, 154],
            [278, 104],
            [318, 46],
            [362, 92],
            [334, 168],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="6.5" fill="var(--c-surface)" />
          ))}
        </g>
      );

    case 'lambda':
      return (
        <g stroke="currentColor" strokeWidth="1.3">
          {/* Lambda-Kurven & Reduktionspfeile */}
          <path d="M44 166c22-48 40-88 64-122M74 102l34 64" />
          <path d="M296 166c22-48 40-88 64-122M326 102l34 64" />
          <path d="M36 56h54l-6-6m6 6l-6 6" />
          <path d="M308 176h54l-6-6m6 6l-6 6" />
          <text x="42" y="42" fill="currentColor" stroke="none" fontSize="12" fontFamily="var(--font-mono)" fontWeight="600">λx.x</text>
          <text x="322" y="44" fill="currentColor" stroke="none" fontSize="12" fontFamily="var(--font-mono)" fontWeight="600">(λf.ff)</text>
        </g>
      );

    case 'register':
      return (
        <g stroke="currentColor" strokeWidth="1.25">
          {/* Registerbänke & Speicherzellen */}
          <rect x="28" y="38" width="96" height="28" rx="4" />
          <path d="M52 38v28M76 38v28M100 38v28" />
          <rect x="28" y="148" width="96" height="28" rx="4" />
          <path d="M52 148v28M76 148v28M100 148v28" />
          <rect x="276" y="38" width="96" height="28" rx="4" />
          <path d="M300 38v28M324 38v28M348 38v28" />
          <rect x="276" y="148" width="96" height="28" rx="4" />
          <path d="M300 148v28M324 148v28M348 148v28" />
          <path d="M76 66v82M324 66v82" strokeDasharray="4 4" />
        </g>
      );

    case 'menge':
      return (
        <g stroke="currentColor" strokeWidth="1.3">
          {/* Venn-Diagramme & Mengenklammern */}
          <circle cx="72" cy="84" r="34" />
          <circle cx="106" cy="84" r="34" />
          <circle cx="304" cy="134" r="34" />
          <circle cx="338" cy="134" r="34" />
          <text x="38" y="170" fill="currentColor" stroke="none" fontSize="14" fontFamily="var(--font-mono)" fontWeight="600">A ∩ B</text>
          <text x="312" y="52" fill="currentColor" stroke="none" fontSize="14" fontFamily="var(--font-mono)" fontWeight="600">𝒫(M)</text>
        </g>
      );

    case 'stack':
      return (
        <g stroke="currentColor" strokeWidth="1.3">
          {/* Gestapelte LIFO-Frames */}
          {[0, 1, 2, 3].map((i) => (
            <rect key={`l-${i}`} x="34" y={156 - i * 24} width="84" height="18" rx="4" />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <rect key={`r-${i}`} x="282" y={156 - i * 24} width="84" height="18" rx="4" />
          ))}
          <path d="M76 40v28m-6-6l6 6 6-6" />
          <path d="M324 68V40m-6 6l6-6 6 6" />
        </g>
      );

    case 'quanti':
    default:
      return (
        <g stroke="currentColor" strokeWidth="1.25">
          {/* Quantenzustands-Orbits & Superposition */}
          <ellipse cx="200" cy="110" rx="136" ry="44" transform="rotate(-14 200 110)" />
          <ellipse cx="200" cy="110" rx="136" ry="44" transform="rotate(14 200 110)" />
          <circle cx="72" cy="82" r="4" fill="currentColor" />
          <circle cx="328" cy="138" r="4" fill="currentColor" />
          <text x="34" y="182" fill="currentColor" stroke="none" fontSize="13" fontFamily="var(--font-mono)" fontWeight="600">|ψ⟩ = α|0⟩ + β|1⟩</text>
        </g>
      );
  }
}
