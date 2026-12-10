import { useState } from 'react'
import Rope from './Rope'
import { useLive, usePresence } from './lib/live'
import { DEFAULT_WARS, type Side } from './lib/wars'

export default function Phone() {
  const [warId, setWarId] = useState(DEFAULT_WARS[0].id)
  const [side, setSide] = useState<Side | null>(null)
  const [pop, setPop] = useState(0)
  const live = useLive(warId, side)
  const online = usePresence(warId, side)
  const { war } = live

  const pick = (id: string) => {
    setWarId(id)
    setSide(null)
  }

  return (
    <div className="phone">
      <header>
        <h1>Holy Wars</h1>
        <div className="online"><i /> {online} online</div>
      </header>
      <p className="tagline">Tabs vs Spaces, settled live. Pick a side, mash the button.</p>
      {live.toast && <div className="toast">{live.toast}</div>}
      <div className="chips">
        {DEFAULT_WARS.map((w) => (
          <button key={w.id} className={w.id === warId ? 'chip on' : 'chip'} onClick={() => pick(w.id)}>
            {w.title}
          </button>
        ))}
      </div>
      <Rope war={war} left={live.left} right={live.right} pulse={live.pulse} />
      {side === null ? (
        <div className="picker">
          <button className="pick left" onClick={() => setSide('left')}>Team {war.left_label}</button>
          <button className="pick right" onClick={() => setSide('right')}>Team {war.right_label}</button>
        </div>
      ) : (
        <div className="tapzone">
          <button
            key={pop}
            className={`tap ${side}`}
            onPointerDown={(e) => {
              e.preventDefault()
              live.tap()
              setPop((p) => p + 1)
            }}
          >
            TAP
            <small>for {side === 'left' ? war.left_label : war.right_label}</small>
          </button>
          <button className="switch" onClick={() => setSide(null)}>switch side</button>
        </div>
      )}
    </div>
  )
}
