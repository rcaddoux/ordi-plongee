/**
 * Logo de l'application (le même dessin que l'icône PWA, `public/icon.svg`), sans le fond carré.
 * Les couleurs passent par des classes CSS pour s'adapter aux habillages couleur et monochrome.
 */
export function AppLogo({ size = 56 }: { size?: number }) {
  return (
    <svg className="app-logo" width={size} height={size} viewBox="60 60 392 392" aria-hidden="true">
      <circle className="logo-dial" cx="256" cy="256" r="188" strokeWidth="16" />
      <g className="logo-grid" strokeWidth="3">
        <line x1="110" y1="200" x2="402" y2="200" />
        <line x1="100" y1="270" x2="412" y2="270" />
        <line x1="110" y1="340" x2="402" y2="340" />
      </g>
      <path className="logo-ceiling-area" d="M186 166 Q280 240 374 166 Z" />
      <path className="logo-ceiling" d="M186 166 Q280 240 374 166" fill="none" strokeWidth="10" strokeLinecap="round" />
      <path
        className="logo-profile"
        d="M128 164 L178 336 L284 336 L318 226 L346 226 L356 196 L372 196 L384 164"
        fill="none"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="logo-dot" cx="284" cy="336" r="14" strokeWidth="6" />
    </svg>
  )
}
