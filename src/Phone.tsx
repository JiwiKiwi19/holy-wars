import { useEffect, useState } from 'react'
import Rope from './Rope'
import Leaderboard, { MyRank } from './Leaderboard'
import { useAuth } from './lib/auth'
import { ensureSession, supabase } from './lib/supabase'
import { VerdictBanner, VerdictInfo } from './Verdict'
import { useLive, usePresence } from './lib/live'
import { DEFAULT_WARS, type Side } from './lib/wars'

const ADJ = ['Spicy', 'Salty', 'Caffeinated', 'Feral', 'Sleepy', 'Turbo', 'Unhinged', 'Holy']
const randomNick = (label: string) => {
  const base = `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${label}er`.slice(0, 12)
  return `${base}-${Math.floor(Math.random() * 90 + 10)}`.slice(0, 16)
}

export default function Phone() {
  const auth = useAuth()
  const [nick, setNick] = useState('')
  const [fighting, setFighting] = useState(false)
  const [warId, setWarId] = useState(DEFAULT_WARS[0].id)
  const [side, setSide] = useState<Side | null>(null)
  const [pop, setPop] = useState(0)
  const live = useLive(warId, side)
  const online = usePresence(warId, side)
  const { war } = live
  const [now, setNow] = useState(Date.now())
  const [cool, setCool] = useState(0)
  const frozen = now < live.frozenUntil
  useEffect(() => {
    if (live.frozenUntil <= Date.now() && cool <= Date.now()) return
    const t = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(t)
  }, [live.frozenUntil, cool])
  const doFreeze = async () => {
    setCool(Date.now() + 10000)
    setNow(Date.now())
    const err = await live.freeze()
    if (err) setCool(0)
  }

  const pick = (id: string) => {
    setWarId(id)
    setSide(null)
    setFighting(false)
  }

  const choose = (s: Side) => {
    setSide(s)
    setNick(randomNick(s === 'left' ? war.left_label : war.right_label))
    setFighting(false)
  }

  const fight = async () => {
    setFighting(true)
    if (await ensureSession()) {
      const { error } = await supabase.rpc('set_nickname', { p_nick: nick })
      if (error && /auth required/i.test(error.message) && (await ensureSession(true)))
        await supabase.rpc('set_nickname', { p_nick: nick })
    }
  }

  return (
    <div className="phone">
      <header>
        <h1>Holy Wars</h1>
        <div className="online"><i /> {online} online</div>
      </header>
      <p className="tagline">Tabs vs Spaces, settled live. Pick a side, mash the button.</p>
      {auth !== 'ready' && <div className="connecting">{auth === 'connecting' ? 'connecting...' : 'read-only (offline)'}</div>}
      {live.banner && <div className="freeze-banner">{live.banner.text}</div>}
      <VerdictBanner text={live.verdict} />
      {live.toast && <div className="toast">{live.toast}</div>}
      <div className="chips">
        {DEFAULT_WARS.map((w) => (
          <button key={w.id} className={w.id === warId ? 'chip on' : 'chip'} onClick={() => pick(w.id)}>
            {w.title}
          </button>
        ))}
      </div>
      <Rope war={war} left={live.left} right={live.right} pulse={live.pulse} frozen={live.frozenSide} />
      <VerdictInfo war={war} tally={live.tally} />
      {side === null ? (
        <div className="picker">
          <button className="pick left" onClick={() => choose('left')}>Team {war.left_label}</button>
          <button className="pick right" onClick={() => choose('right')}>Team {war.right_label}</button>
        </div>
      ) : (
        <div className="tapzone">
          {!fighting && (
            <div className="nickrow">
              <input value={nick} maxLength={16} onChange={(e) => setNick(e.target.value)} aria-label="Nickname" />
              <button className="fight" disabled={!nick.trim()} onClick={() => void fight()}>Fight</button>
            </div>
          )}
          <button
            key={pop}
            className={`tap ${side}${frozen ? ' frozen' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault()
              if (frozen) return
              live.tap()
              setPop((p) => p + 1)
            }}
          >
            {frozen ? `❄️ ${Math.max(0, Math.ceil((live.frozenUntil - now) / 1000))}` : 'TAP'}
            <small>{frozen ? 'frozen!' : 'for'} {side === 'left' ? war.left_label : war.right_label}</small>
          </button>
          <div className="charge">
            <div className="charge-bar">
              {[0, 1, 2].map((i) => <i key={i} className={i < live.charges ? 'on' : ''} />)}
            </div>
            {live.charges >= 1 && (
              <button className="freeze-btn" disabled={now < cool} onClick={() => void doFreeze()}>
                ❄️ FREEZE Team {side === 'left' ? war.right_label : war.left_label}
              </button>
            )}
          </div>
          <button className="switch" onClick={() => setSide(null)}>switch side</button>
        </div>
      )}
      <MyRank board={live.board} />
      <Leaderboard board={live.board} title="Top fighters" />
    </div>
  )
}
