import { fmt, type War } from './lib/wars'

interface Props {
  war: War
  left: number
  right: number
  pulse: number
  big?: boolean
  frozen?: 'left' | 'right' | null
}

/** Knot position 0..100 (%) from tanh of the normalized diff. */
export function knotPos(left: number, right: number): number {
  const scale = Math.max((left + right) * 0.4, 25)
  return 50 + 44 * Math.tanh((right - left) / scale)
}

export default function Rope({ war, left, right, pulse, big, frozen }: Props) {
  const pos = knotPos(left, right)
  const lead = left === right ? null : left > right ? 'left' : 'right'
  return (
    <div className={`rope-card${big ? ' big' : ''}`}>
      <div className="rope-title">{war.title}</div>
      <div className="rope-sides">
        <div className={`side left${lead === 'left' ? ' lead' : ''}`}>
          <div className="label">{war.left_label}</div>
          <div className="total">{fmt(left)}</div>
        </div>
        <div className={`side right${lead === 'right' ? ' lead' : ''}`}>
          <div className="label">{war.right_label}</div>
          <div className="total">{fmt(right)}</div>
        </div>
      </div>
      {frozen && <div className={`ice ${frozen}`} />}
      <div className="rope-track">
        <div className="rope-line" />
        <div className="rope-fill left" style={{ width: `${pos}%` }} />
        <div className="rope-fill right" style={{ width: `${100 - pos}%` }} />
        <div className="center-mark" />
        <div className="knot-wrap" style={{ left: `${pos}%` }}>
          <div key={pulse % 2} className={`knot${pulse ? ' shake' : ''}`}>
            <span className="flag" />
          </div>
        </div>
      </div>
    </div>
  )
}
