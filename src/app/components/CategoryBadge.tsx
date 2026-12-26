import type { CategoryVisual } from '../../domain/presentation.ts'

interface CategoryBadgeProps {
  readonly visual: CategoryVisual
  readonly compact?: boolean
}

/**
 * Displays a category with its user-editable colour swatch, deterministic non-colour symbol,
 * automatic >=3:1 dark outline for low-contrast choices, and visible label on high-contrast surface.
 */
export function CategoryBadge({ visual, compact = false }: CategoryBadgeProps) {
  const { colour, symbol, name, accessibility } = visual
  const borderColor = accessibility.needsOutline ? accessibility.outlineColour : colour

  return (
    <span className="cat-chip" data-category-id={visual.id} data-category-colour={colour}>
      <span
        className="cat-swatch"
        aria-hidden="true"
        style={{
          backgroundColor: colour,
          color: accessibility.textOnFill,
          border: `2px solid ${borderColor}`,
        }}
      >
        {symbol}
      </span>
      <span>{name}</span>
      {!compact && accessibility.needsOutline && (
        <span className="visually-hidden"> (outlined for contrast)</span>
      )}
    </span>
  )
}
