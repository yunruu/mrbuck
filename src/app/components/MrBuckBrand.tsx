import type { CSSProperties } from 'react'

interface MrBuckMarkProps {
  readonly size?: number
  readonly decorative?: boolean
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * Friendly 2D MrBuck mascot mark: rounded face with curved buck antlers
 * carrying angled dollar signs integrated into both the left and right horns.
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
      aria-label={decorative ? undefined : 'MrBuck friendly buck with angled dollar signs hanging from both antlers'}
    >
      {!decorative && <title>MrBuck</title>}
      <rect x="6" y="6" width="180" height="180" rx="40" fill="#F6FAFD" stroke="#B3CFE5" strokeWidth="6" />
      <path
        d="M74 88 C66 70 61 52 67 31"
        fill="none"
        stroke="#1A3D63"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M65 65 C57 44 45 43.5 41.8 52"
        fill="none"
        stroke="#1A3D63"
        strokeWidth="6.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(36 68) rotate(20)">
        <path
          d="M0 -18 L0 16 M8.6 -7.6 C8.6 -11.8 4.9 -13.8 0 -13.8 C-4.9 -13.8 -8.6 -11.6 -8.6 -7.4 C-8.6 -3.4 -4.5 -1.8 0 -0.5 C4.9 0.9 8.6 2.6 8.6 6.9 C8.6 11.2 4.9 13.8 0 13.8 C-4.9 13.8 -8.6 11.4 -8.6 7.2"
          fill="none"
          stroke="#1A3D63"
          strokeWidth="5.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M118 88 C126 70 131 52 125 31"
        fill="none"
        stroke="#1A3D63"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M127 65 C135 44 147 43.5 150.2 52"
        fill="none"
        stroke="#1A3D63"
        strokeWidth="6.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(156 68) rotate(-20)">
        <path
          d="M0 -18 L0 16 M8.6 -7.6 C8.6 -11.8 4.9 -13.8 0 -13.8 C-4.9 -13.8 -8.6 -11.6 -8.6 -7.4 C-8.6 -3.4 -4.5 -1.8 0 -0.5 C4.9 0.9 8.6 2.6 8.6 6.9 C8.6 11.2 4.9 13.8 0 13.8 C-4.9 13.8 -8.6 11.4 -8.6 7.2"
          fill="none"
          stroke="#1A3D63"
          strokeWidth="5.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path d="M61 102 C43 93 31 94 29 104 C28 114 42 122 60 119 Z" fill="#1A3D63" />
      <path d="M55 106 C46 102 39 103 38 107 C38 111 45 115 55 113 Z" fill="#B3CFE5" />
      <path d="M131 102 C149 93 161 94 163 104 C164 114 150 122 132 119 Z" fill="#1A3D63" />
      <path d="M137 106 C146 102 153 103 154 107 C154 111 147 115 137 113 Z" fill="#B3CFE5" />
      <path
        d="M54 114 C54 91 72 81 96 81 C120 81 138 91 138 114 C138 142 122 167 96 167 C70 167 54 142 54 114 Z"
        fill="#1A3D63"
      />
      <circle cx="78.5" cy="118" r="4.8" fill="#F6FAFD" />
      <circle cx="113.5" cy="118" r="4.8" fill="#F6FAFD" />
      <ellipse cx="96" cy="145" rx="23.5" ry="15.5" fill="#B3CFE5" />
      <ellipse cx="96" cy="139" rx="7.6" ry="5.1" fill="#0A1931" />
      <path d="M89 149.5 Q96 155 103 149.5" fill="none" stroke="#0A1931" strokeWidth="3.5" strokeLinecap="round" />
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
