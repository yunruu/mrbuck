import { useState, type CSSProperties } from 'react'
import {
  BRAND_PALETTE,
  formatSgd,
  type BudgetReviewRow,
  type CashFlowCategorySlice,
  type CategoryPattern,
} from '../../domain/presentation.ts'
import { CategoryBadge } from './CategoryBadge.tsx'

function patternClass(pattern: CategoryPattern): string {
  return pattern === 'solid' ? '' : `pat-${pattern}`
}

export function BudgetComparisonChart({
  rows,
  month,
}: {
  readonly rows: readonly BudgetReviewRow[]
  readonly month: string
}) {
  const [showTable, setShowTable] = useState(false)
  const maxMinor = Math.max(100, ...rows.map((r) => Math.max(r.capacity, Math.abs(r.spent))))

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
          const plannedPct = Math.min(100, Math.round((row.capacity / maxMinor) * 1000) / 10)
          const spentPct = Math.min(100, Math.round((Math.max(0, row.spent) / maxMinor) * 1000) / 10)
          const borderColor = row.visual.accessibility.needsOutline
            ? BRAND_PALETTE.ink
            : row.visual.colour

          return (
            <li key={row.visual.id} className="bar-chart-item" data-budget-category={row.visual.id}>
              <div className="bar-chart-meta">
                <div className="cluster">
                  <CategoryBadge visual={row.visual} />
                  {row.kind === 'commitment' && <span className="badge">Commitment</span>}
                  {row.roll && <span className="badge">Rollover</span>}
                  {row.over && (
                    <span className="badge badge-danger">
                      <span aria-hidden="true">▲</span> Over by {formatSgd(Math.abs(row.balance))}
                    </span>
                  )}
                </div>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {formatSgd(row.spent)} / {formatSgd(row.capacity)}
                </span>
              </div>

              <div
                className="bar-track"
                style={{ blockSize: '1.75rem', padding: '0.2rem' }}
                role="img"
                aria-label={`${row.visual.name}: spent ${formatSgd(row.spent)} of ${formatSgd(row.capacity)} ${row.kind === 'commitment' ? 'commitment' : 'budget'}${row.over ? `, over by ${formatSgd(Math.abs(row.balance))}` : ''}`}
              >
                {plannedPct > 0 && (
                  <div className="bar-planned-band" style={{ width: `calc(${plannedPct}% - 4px)` }} aria-hidden="true" />
                )}
                {spentPct > 0 && (
                  <div
                    className={`bar-fill ${patternClass(row.visual.pattern)}`}
                    style={
                      {
                        width: `max(0.5rem, ${spentPct}%)`,
                        backgroundColor: row.visual.colour,
                        border: `2px solid ${borderColor}`,
                        '--pat-ink': row.visual.accessibility.textOnFill,
                      } as CSSProperties
                    }
                    aria-hidden="true"
                  />
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {showTable && (
        <div className="table-scroll" tabIndex={0} role="region" aria-label={`Budget comparison table for ${month}`}>
          <table className="data-table">
            <caption>Budget comparison data for {month}</caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Type</th>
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
                  <td>{row.kind === 'commitment' ? 'Commitment' : 'Flexible'}</td>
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
  const label = direction === 'inflow' ? 'Inflows' : 'Outflows'
  const signedTotal = direction === 'inflow' ? formatSgd(totalMinor, { signed: true }) : formatSgd(-totalMinor, { signed: true })
  const positiveSlices = slices.filter((s) => s.minor > 0)

  function formatSliceAmount(minor: number): string {
    return direction === 'inflow' ? formatSgd(minor, { signed: true }) : formatSgd(-minor, { signed: true })
  }

  return (
    <figure className="chart-figure" data-testid={`cashflow-${direction}-chart`}>
      <div className="cluster" style={{ justifyContent: 'space-between' }}>
        <figcaption>
          <strong>
            {label} ({signedTotal})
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
          {positiveSlices.length > 0 && (
            <div
              className="bar-track"
              style={{ blockSize: '1.5rem' }}
              role="img"
              aria-label={`${label} breakdown for ${month}: ${positiveSlices.map((s) => `${s.name} ${s.sharePct}%`).join(', ')}`}
            >
              <div className="bar-stacked" aria-hidden="true">
                {positiveSlices.map((slice) => (
                  <div
                    key={slice.categoryId}
                    className={`bar-segment ${patternClass(slice.pattern)}`}
                    style={
                      {
                        width: `${slice.sharePct}%`,
                        backgroundColor: slice.colour,
                        '--pat-ink': slice.accessibility.textOnFill,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            </div>
          )}

          <ul className="bar-chart-list" role="list">
            {slices.map((slice) => {
              const borderColor = slice.accessibility.needsOutline ? BRAND_PALETTE.ink : slice.colour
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
                      {formatSliceAmount(slice.minor)}
                      {slice.minor > 0 ? ` (${slice.sharePct}%)` : ' (net refund)'}
                    </span>
                  </div>
                  {slice.minor > 0 && (
                    <div className="bar-track" style={{ blockSize: '1rem', padding: '1px' }} aria-hidden="true">
                      <div
                        className={`bar-fill ${patternClass(slice.pattern)}`}
                        style={
                          {
                            width: `max(0.5rem, ${slice.sharePct}%)`,
                            backgroundColor: slice.colour,
                            border: `2px solid ${borderColor}`,
                            '--pat-ink': slice.accessibility.textOnFill,
                          } as CSSProperties
                        }
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>

          {showTable && (
            <div className="table-scroll" tabIndex={0} role="region" aria-label={`${label} by category table for ${month}`}>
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
                      <td className="num">{formatSliceAmount(slice.minor)}</td>
                      <td className="num">{slice.minor > 0 ? `${slice.sharePct}%` : '—'}</td>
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
