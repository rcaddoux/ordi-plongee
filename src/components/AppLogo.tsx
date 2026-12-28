import { useId } from 'react'

/**
 * Logo de l'application (logo 3A « Immersion » : écran à moitié rempli d'eau, avec une bulle),
 * en version contour, sans le fond de l'icône PWA (`public/icon.svg`). La grosse bulle est
 * découpée dans l'eau par un masque, pour laisser voir le fond de l'écran quel que soit l'habillage.
 * Les couleurs passent par des classes CSS pour s'adapter aux habillages couleur et monochrome.
 */
export function AppLogo({ size = 56 }: { size?: number }) {
  const maskId = `logo-bulle-${useId().replace(/:/g, '')}`
  return (
    <svg className="app-logo" width={size} height={size} viewBox="14 14 172 172" aria-hidden="true">
      <mask id={maskId}>
        <rect x="0" y="0" width="200" height="200" fill="#fff" />
        <circle cx="84" cy="128" r="16" fill="#000" />
      </mask>
      <rect className="logo-frame" x="22" y="22" width="156" height="156" rx="46" fill="none" strokeWidth="13" />
      <path
        className="logo-water"
        d="M39 92 C54 78 72 78 88 90 C106 104 126 108 161 88 V132 A29 29 0 0 1 132 161 H68 A29 29 0 0 1 39 132 Z"
        mask={`url(#${maskId})`}
      />
      <circle className="logo-water" cx="122" cy="66" r="10" />
    </svg>
  )
}
