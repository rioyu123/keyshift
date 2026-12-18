import { useId, type CSSProperties } from 'react'

export function Gauge({
  weight,
  total,
  pay,
  replace,
  approval,
}: {
  approval?: { available: number; required: number; total: number }
  weight: number
  total: number
  pay: number
  replace: number
}) {
  const id = useId()
  // Current signers decide adoption. The draft can never vote itself in.
  const shown = approval?.available ?? weight
  const limit = approval?.required ?? total
  const ratio = limit ? Math.min(shown / limit, 1) : 0
  const target = approval
    ? Math.min(approval.required, limit)
    : Math.min(total, Math.max(pay, replace))
  const gapArc = limit ? (Math.max(0, target - shown) * 100) / limit : 0
  const units = limit > 1 && limit <= 20 ? limit : 1
  const gap = units === 1 ? 0 : units <= 8 ? 1.1 : 0.65
  const digits = Math.max(limit, shown, total)
  const size = digits > 999 ? 'huge' : digits > 99 ? 'large' : digits > 9 ? 'medium' : ''
  return (
    <div
      className={'gauge ' + size + (approval ? ' adoption-gauge' : '')}
      style={{ '--target-angle': ratio * 360 + 'deg' } as CSSProperties}
      role="img"
      aria-label={
        (approval
          ? 'Approval now: ' +
            shown +
            ' of ' +
            approval.total +
            ' available weight, ' +
            approval.required +
            ' required. After adoption: '
          : '') +
        weight +
        ' of ' +
        total +
        ' assumed weight available. Payment requires ' +
        pay +
        '. Replacement requires ' +
        replace +
        '.'
      }
    >
      <svg viewBox="0 0 200 200" fill="none" aria-hidden>
        <defs>
          <linearGradient
            className="capacity"
            id={id + 'fill'}
            x1="0.21"
            y1="0.03"
            x2="0.62"
            y2="0.99"
          >
            <stop stopColor="#50afff" />
            <stop offset=".21" stopColor="#30f0f5" />
            <stop offset=".53" stopColor="#24cfff" />
            <stop offset=".79" stopColor="#438dff" />
            <stop offset="1" stopColor="#9087ff" />
          </linearGradient>
          <linearGradient id={id + 'track'} x1=".38" y1="0" x2=".1" y2="1">
            <stop stopColor="#62789b" />
            <stop offset="1" stopColor="#313f5f" />
          </linearGradient>
          <mask id={id + 'cuts'}>
            <circle
              cx="100"
              cy="100"
              r="89"
              transform="rotate(-90 100 100)"
              stroke="white"
              strokeWidth="14"
              pathLength="100"
              strokeDasharray={100 / units - gap + ' ' + gap}
              strokeDashoffset={-gap / 2}
            />
          </mask>
          <mask id={id + 'level'}>
            <circle
              cx="100"
              cy="100"
              r="89"
              transform="rotate(-90 100 100)"
              stroke="white"
              strokeWidth="17"
              className="arc"
              pathLength="100"
              strokeDasharray={ratio * 100 + ' 100'}
            />
          </mask>
        </defs>
        <g mask={`url(#${id}cuts)`}>
          <circle cx="100" cy="100" r="89" stroke={`url(#${id}track)`} strokeWidth="16" />
          <circle
            cx="100"
            cy="100"
            r="89"
            stroke={`url(#${id}fill)`}
            strokeWidth="16"
            mask={`url(#${id}level)`}
          />
          <circle
            className="sheen"
            cx="100"
            cy="100"
            r="89"
            pathLength="100"
            stroke="#ccf7ff"
            strokeOpacity=".46"
            strokeWidth="3"
            transform="rotate(-90 100 100)"
            strokeDasharray={ratio * 100 + ' 100'}
            mask={`url(#${id}level)`}
          />
          <circle cx="100" cy="100" r="95.55" stroke="white" strokeOpacity=".23" strokeWidth=".8" />
          <circle
            cx="100"
            cy="100"
            r="82.3"
            stroke="#deecff"
            strokeOpacity=".25"
            strokeWidth=".6"
          />
        </g>
        {gapArc > 0 && (
          <circle
            className="deficit"
            strokeOpacity={approval ? 0 : 0.6}
            cx="100"
            cy="100"
            r="89"
            pathLength="100"
            transform={`rotate(${ratio * 360 - 90} 100 100)`}
            stroke="#ffca65"
            strokeWidth="7"
            strokeDasharray="0.45 0.85"
            mask={`url(#${id}shortfall)`}
          />
        )}
        <defs>
          <mask id={id + 'shortfall'}>
            <circle
              cx="100"
              cy="100"
              r="89"
              pathLength="100"
              stroke="white"
              strokeWidth="10"
              strokeDasharray={gapArc + ' 100'}
            />
          </mask>
        </defs>
        {approval ? (
          <>
            {limit > 0 && approval.required <= limit && (
              <g transform={`rotate(${(360 * approval.required) / limit} 100 100)`}>
                <path d="M100 5V19" stroke="#101731" strokeWidth="3" />
                <path d="M100 5V19" stroke="white" strokeWidth="1.2" />
                <circle cx="100" cy="11" r="2.3" fill="white" stroke="#17203b" />
              </g>
            )}
          </>
        ) : null}
        {!approval &&
          [pay, replace].map((value, index) =>
            value > total || !total ? null : (
              <g
                key={index + '-' + (value <= weight)}
                style={{ color: value <= weight ? 'var(--green)' : 'var(--amber)' }}
                className={
                  (index ? 'replacement-pin' : 'payment-pin') +
                  (value <= weight ? ' reached-pin' : '')
                }
                transform={`rotate(${(360 * value) / total} 100 100) translate(${pay === replace ? (index ? 3.4 : -3.4) : 0} 0)`}
              >
                <path
                  d={index ? 'M96.5 19 103.5 19 100 24Z' : 'M97.5 19H102.5V24H97.5Z'}
                  fill="currentColor"
                />
                <path d="M100 8 V19" stroke="#07162e" strokeWidth="2.6" />
                <path d="M100 8 V19" stroke="currentColor" strokeWidth="1.1" />
                <circle
                  cx="100"
                  cy="11"
                  r="2.25"
                  stroke="#0c1a34"
                  strokeWidth="1.2"
                  fill="currentColor"
                />
              </g>
            ),
          )}
      </svg>
      <div className="dial-legend" aria-hidden>
        {approval ? (
          <b>
            {shown < approval.required ? approval.required - shown + ' short' : 'Enough weight'}
          </b>
        ) : (
          <>
            <b className={pay <= weight ? 'ok' : 'bad'}>Pay {pay}</b>
            <b className={replace <= weight ? 'ok' : 'bad'}>Replace {replace}</b>
          </>
        )}
      </div>
      <div className="readout">
        <b className="weight-label">{approval ? 'To approve' : 'Weight now'}</b>
        <div>
          <strong>{shown}</strong>
          {(!approval || shown <= limit) && <span> / {limit}</span>}
        </div>
        <small>
          {approval ? (
            <b className={shown < approval.required ? 'gap-label' : 'ok'}>
              {shown <= approval.required ? 'Weight' : 'Needs ' + approval.required}
            </b>
          ) : weight < replace ? (
            <b className="gap-label">
              {replace - weight} short <em>to replace</em>
            </b>
          ) : weight < pay ? (
            <b className="gap-label">
              {pay - weight} short <em>to pay</em>
            </b>
          ) : (
            'Both met'
          )}
        </small>
        <span aria-hidden className="inspect pay-caption">
          Pay · {pay}
        </span>
        <span aria-hidden className="inspect change-caption">
          Replace · {replace}
        </span>
      </div>
    </div>
  )
}

// Each pulse travels along the exact path used for its conductor. Stop
// after the response to a change so the static state stays easy to read.
export function Wire({
  d,
  off = false,
  order,
  future = false,
}: {
  d: string
  off?: boolean
  order: number
  future?: boolean
}) {
  const id = useId()
  return (
    <g className={off ? 'quiet' : future ? 'prospective' : 'conducting'}>
      <path d={d} id={id} className={off ? 'dashed' : ''} pathLength="100" />
      {!off && !future && (
        <use
          href={'#' + id}
          className="pulse"
          style={{ animationDelay: (order < 3 ? order * 14 : 145 + (order - 3) * 19) + 'ms' }}
        />
      )}
    </g>
  )
}
