import type { CSSProperties } from 'react'

interface MrBuckMarkProps {
  readonly size?: number
  readonly decorative?: boolean
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * Friendly 2D MrBuck mascot mark: rounded face, simple branching antlers,
 * and a clearly separated floating oval halo carrying a single dollar sign.
 * Use for welcome, onboarding, brand header, and positive milestones only.
 * Never place inside dense transaction tables or shortfall/deficit messages.
 */
export function MrBuckMark({ size = 40, decorative = false, className, style }: MrBuckMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 192 192"
      width={size}
      height={size}
      className={className}
      style={style}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : 'MrBuck friendly buck with dollar-sign halo'}
    >
      {!decorative && <title>MrBuck</title>}
      <rect x="6" y="6" width="180" height="180" rx="40" fill="#F6FAFD" stroke="#B3CFE5" strokeWidth="6" />
      <ellipse cx="96" cy="32" rx="35" ry="15" fill="#B3CFE5" fillOpacity="0.34" stroke="#4A7FA7" strokeWidth="5" />
      <path
        d="M96 22.5v19M102 27c0-2.1-2.6-3.4-6-3.4s-6 1.3-6 3.4c0 2.2 2.5 3 6 3.6 3.5 .6 6 1.4 6 3.7 0 2.2-2.6 3.6-6 3.6s-6-1.4-6-3.6"
        fill="none"
        stroke="#0A1931"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M74 98 C66 85 59 72 51 60 M63 79 L74 64"
        fill="none"
        stroke="#1A3D63"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M118 98 C126 85 133 72 141 60 M129 79 L118 64"
        fill="none"
        stroke="#1A3D63"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M62 106 C45 97 33 98 31 108 C30 118 44 126 61 123 Z" fill="#1A3D63" />
      <path d="M56 110 C47 106 40 107 39 111 C39 115 46 119 56 117 Z" fill="#B3CFE5" />
      <path d="M130 106 C147 97 159 98 161 108 C162 118 148 126 131 123 Z" fill="#1A3D63" />
      <path d="M136 110 C145 106 152 107 153 111 C153 115 146 119 136 117 Z" fill="#B3CFE5" />
      <path
        d="M55 118 C55 96 73 86 96 86 C119 86 137 96 137 118 C137 145 121 169 96 169 C71 169 55 145 55 118 Z"
        fill="#1A3D63"
      />
      <circle cx="79" cy="122" r="4.6" fill="#F6FAFD" />
      <circle cx="113" cy="122" r="4.6" fill="#F6FAFD" />
      <ellipse cx="96" cy="148" rx="23" ry="15" fill="#B3CFE5" />
      <ellipse cx="96" cy="142" rx="7.5" ry="5" fill="#0A1931" />
      <path d="M89 152 Q96 157.5 103 152" fill="none" stroke="#0A1931" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  )
}

export function MrBuckWordmark({ iconSize = 36, compact = false }: { readonly iconSize?: number; readonly compact?: boolean }) {
  return (
    <span className="brand-lockup">
      <MrBuckMark size={iconSize} decorative />
      <span className="brand-wordmark">
        <span className="brand-name">MrBuck</span>
        {!compact && <span className="brand-tagline">Private SGD Budget</span>}
      </span>
    </span>
  )
}
