import { useId, useState } from 'react'
import {
  BRAND_PALETTE,
  formatSgd,
  type CashFlowCategorySlice,
  type CategoryPattern,
  type CategoryVisual,
} from '../../domain/presentation.ts'
import { CategoryBadge } from './CategoryBadge.tsx'

function PatternDefs({
  prefix,
  items,
}: {
  readonly prefix: string
  readonly items: readonly { readonly id: string; readonly colour: string; readonly pattern: CategoryPattern; readonly ink: string }[]
}) {
  return (
    <defs>
      {items.map((item) => {
        const pid = `${prefix}-${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
        const stroke = item.ink
        const opacity = 0.24
        return (
          <pattern key={pid} id={pid} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill={item.colour} />
            {item.pattern === 'diagonal' && (
              <path d="M-2,10 l12,-12 M0,12 l12,-12" stroke={stroke} strokeOpacity={opacity} strokeWidth="1.6" />
            )}
            {item.pattern === 'dots' && <circle cx="5" cy="5" r="1.7" fill={stroke} fillOpacity={opacity} />}
            {item.pattern === 'cross' && (
              <path d="M0,5 H10 M5,0 V10" stroke={stroke} strokeOpacity={opacity} strokeWidth="1.3" />
            )}
            {item.pattern === 'vertical' && (
              <path d="M5,0 V10" stroke={stroke} strokeOpacity={opacity} strokeWidth="1.8" />
            )}
            {item.pattern === 'horizontal' && (
              <path d="M0,5 H10" stroke={stroke} strokeOpacity={opacity} strokeWidth="1.8" />
            )}
            {item.pattern === 'rings' && (
              <circle cx="5" cy="5" r="3" fill="none" stroke={stroke} strokeOpacity={opacity} strokeWidth="1.3" />
            )}
            {item.pattern === 'chevron' && (
              <path d="M0,7 L5,2 L10,7" fill="none" stroke={stroke} strokeOpacity={opacity} strokeWidth="1.5" />
            )}
          </pattern>
        )
      })}
    </defs>
  )
}

export interface BudgetChartRow {
  readonly visual: CategoryVisual
  readonly planned: number
  readonly incoming: number
  readonly spent: number
  readonly balance: number
  readonly roll: boolean
}

export function BudgetComparisonChart({
  rows,
  month,
}: {
  readonly rows: readonly BudgetChartRow[]
  readonly month: string
}) {
  const [showTable, setShowTable] = useState(false)
  const prefix = useId().replace(/:/g, '')
  const maxMinor = Math.max(
    100,
    ...rows.map((r) => Math.max(r.planned + r.incoming, r.spent)),
  )

  return (
    <figure className="chart-figure" data-testid="budget-chart">
      <div className="cluster" style={{ justifyContent: 'space-between' }}>
        <figcaption>
          Planned budget + carry vs actual spending in {month}. Patterns, labels, and dark outlines preserve legibility for custom colours.
        </figcaption>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-expanded={showTable}
          onClick={() => setShowTable((v) => !v)}
        >
          {showTable ? 'Hide data table' : 'View data table'}
        </button>
      </div>

      <ul className="bar-chart-list" role="list">
        {rows.map((row) => {
          const capacity = row.planned + row.incoming
          const plannedPct = Math.min(100, Math.round((capacity / maxMinor) * 1000) / 10)
          const spentPct = Math.min(100, Math.round((row.spent / maxMinor) * 1000) / 10)
          const over = row.balance < 0
          const pid = `${prefix}-${row.visual.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
          const stroke = row.visual.accessibility.needsOutline
            ? BRAND_PALETTE.ink
            : row.visual.colour

          return (
            <li key={row.visual.id} className="bar-chart-item" data-budget-category={row.visual.id}>
              <div className="bar-chart-meta">
                <div className="cluster">
                  <CategoryBadge visual={row.visual} />
                  {row.roll && <span className="badge">Rollover</span>}
                  {over && (
                    <span className="badge badge-danger">
                      <span aria-hidden="true">▲</span> Over by {formatSgd(Math.abs(row.balance))}
                    </span>
                  )}
                </div>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {formatSgd(row.spent)} / {formatSgd(capacity)}
                </span>
              </div>

              <div className="bar-track" style={{ blockSize: '1.75rem' }}>
                <svg
                  className="bar-svg"
                  viewBox="0 0 400 28"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`${row.visual.name}: spent ${formatSgd(row.spent)} of ${formatSgd(capacity)} budget${over ? `, over by ${formatSgd(Math.abs(row.balance))}` : ''}`}
                >
                  <PatternDefs
                    prefix={prefix}
                    items={[
                      {
                        id: row.visual.id,
                        colour: row.visual.colour,
                        pattern: row.visual.pattern,
                        ink: row.visual.accessibility.textOnFill,
                      },
                    ]}
                  />
                  {/* Planned capacity marker track */}
                  {plannedPct > 0 && (
                    <rect
                      x="1"
                      y="2"
                      width={Math.max(4, (plannedPct / 100) * 398)}
                      height="24"
                      rx="4"
                      fill="#E6F0F8"
                      stroke="#4A7FA7"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                  )}
                  {/* Actual spent bar in user category colour + pattern + >=3:1 border */}
                  {spentPct > 0 && (
                    <rect
                      x="1"
                      y="5"
                      width={Math.max(6, (spentPct / 100) * 398)}
                      height="18"
                      rx="3"
                      fill={`url(#${pid})`}
                      stroke={stroke}
                      strokeWidth="2"
                    />
                  )}
                </svg>
              </div>
            </li>
          )
        })}
      </ul>

      {showTable && (
        <div className="table-scroll">
          <table className="data-table">
            <caption>Budget comparison data for {month}</caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col" className="num">Planned</th>
                <th scope="col" className="num">Carry</th>
                <th scope="col" className="num">Spent</th>
                <th scope="col" className="num">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.visual.id}>
                  <th scope="row">
                    {row.visual.symbol} {row.visual.name}
                  </th>
                  <td className="num">{formatSgd(row.planned)}</td>
                  <td className="num">{formatSgd(row.incoming)}</td>
                  <td className="num">{formatSgd(row.spent)}</td>
                  <td className="num">{formatSgd(row.balance, { signed: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  )
}

export function CashFlowCategoryChart({
  direction,
  totalMinor,
  slices,
  month,
}: {
  readonly direction: 'inflow' | 'outflow'
  readonly totalMinor: number
  readonly slices: readonly CashFlowCategorySlice[]
  readonly month: string
}) {
  const [showTable, setShowTable] = useState(false)
  const prefix = useId().replace(/:/g, '')
  const sign = direction === 'inflow' ? '+' : '−'
  const label = direction === 'inflow' ? 'Inflows' : 'Outflows'

  return (
    <figure className="chart-figure" data-testid={`cashflow-${direction}-chart`}>
      <div className="cluster" style={{ justifyContent: 'space-between' }}>
        <figcaption>
          <strong>
            {sign} {label} ({formatSgd(totalMinor, { signed: direction === 'inflow' })})
          </strong>{' '}
          in {month} by category.
        </figcaption>
        {slices.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-expanded={showTable}
            onClick={() => setShowTable((v) => !v)}
          >
            {showTable ? 'Hide table' : 'Table'}
          </button>
        )}
      </div>

      {slices.length === 0 ? (
        <p className="field-hint">No recorded {label.toLowerCase()} in {month} yet.</p>
      ) : (
        <>
          {/* Proportional stacked composition bar */}
          <div className="bar-track" style={{ blockSize: '1.5rem' }}>
            <svg
              className="bar-svg"
              viewBox="0 0 400 24"
              preserveAspectRatio="none"
              role="img"
              aria-label={`${label} breakdown for ${month}: ${slices.map((s) => `${s.name} ${s.sharePct}%`).join(', ')}`}
            >
              <PatternDefs
                prefix={prefix}
                items={slices.map((s) => ({
                  id: s.categoryId,
                  colour: s.colour,
                  pattern: s.pattern,
                  ink: s.accessibility.textOnFill,
                }))}
              />
              {(() => {
                let x = 0
                return slices.map((slice) => {
                  const width = totalMinor > 0 ? (slice.minor / totalMinor) * 400 : 0
                  const startX = x
                  x += width
                  const pid = `${prefix}-${slice.categoryId.replace(/[^a-zA-Z0-9_-]/g, '_')}`
                  return (
                    <rect
                      key={slice.categoryId}
                      x={startX}
                      y="1"
                      width={Math.max(2, width)}
                      height="22"
                      fill={`url(#${pid})`}
                      stroke={BRAND_PALETTE.ink}
                      strokeWidth="1.5"
                    />
                  )
                })
              })()}
            </svg>
          </div>

          {/* Per-category legend + proportional bars */}
          <ul className="bar-chart-list" role="list">
            {slices.map((slice) => {
              const pid = `${prefix}-row-${slice.categoryId.replace(/[^a-zA-Z0-9_-]/g, '_')}`
              const stroke = slice.accessibility.needsOutline ? BRAND_PALETTE.ink : slice.colour
              return (
                <li
                  key={slice.categoryId}
                  className="bar-chart-item"
                  data-flow-direction={direction}
                  data-flow-category={slice.categoryId}
                  data-flow-colour={slice.colour}
                >
                  <div className="bar-chart-meta">
                    <CategoryBadge
                      visual={{
                        id: slice.categoryId,
                        name: slice.name,
                        parent: null,
                        colour: slice.colour,
                        symbol: slice.symbol,
                        pattern: slice.pattern,
                        accessibility: slice.accessibility,
                        defaultColour: slice.colour,
                        isCustomColour: false,
                      }}
                    />
                    <span className="tabular" style={{ fontWeight: 700 }}>
                      {sign}
                      {formatSgd(slice.minor)} ({slice.sharePct}%)
                    </span>
                  </div>
                  <div className="bar-track" style={{ blockSize: '1rem' }}>
                    <svg className="bar-svg" viewBox="0 0 400 16" preserveAspectRatio="none" aria-hidden="true">
                      <PatternDefs
                        prefix={`${prefix}-row`}
                        items={[
                          {
                            id: slice.categoryId,
                            colour: slice.colour,
                            pattern: slice.pattern,
                            ink: slice.accessibility.textOnFill,
                          },
                        ]}
                      />
                      <rect
                        x="1"
                        y="1"
                        width={Math.max(8, (slice.sharePct / 100) * 398)}
                        height="14"
                        rx="3"
                        fill={`url(#${pid})`}
                        stroke={stroke}
                        strokeWidth="1.8"
                      />
                    </svg>
                  </div>
                </li>
              )
            })}
          </ul>

          {showTable && (
            <div className="table-scroll">
              <table className="data-table">
                <caption>
                  {label} by category for {month}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    <th scope="col" className="num">Direction</th>
                    <th scope="col" className="num">Amount</th>
                    <th scope="col" className="num">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {slices.map((slice) => (
                    <tr key={slice.categoryId}>
                      <th scope="row">
                        {slice.symbol} {slice.name}
                      </th>
                      <td className="num">{direction === 'inflow' ? '+ Inflow' : '− Outflow'}</td>
                      <td className="num">
                        {sign}
                        {formatSgd(slice.minor)}
                      </td>
                      <td className="num">{slice.sharePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </figure>
  )
}
