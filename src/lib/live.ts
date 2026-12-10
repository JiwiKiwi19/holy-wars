import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase, hasBackend, ensureSession } from './supabase'
import { DEFAULT_WARS, type Side, type War } from './wars'

const FLUSH_MS = 2000
const MAX_PER_WINDOW = 24 // > 12 taps/sec sustained over the 2s window => bot
const RECONCILE_MS = 3000

export interface BoardRow {
  nickname: string
  side: Side
  taps: number
  flagged: boolean
  is_me: boolean
}

export interface Banner {
  text: string
  side: Side
}

export interface Tally {
  left: number
  right: number
}

export interface Live {
  verdict: string | null
  tally: Tally | null
  charges: number
  frozenUntil: number
  frozenSide: Side | null
  banner: Banner | null
  freeze: () => Promise<string | null>
  board: BoardRow[]
  war: War
  left: number
  right: number
  pulse: number
  toast: string | null
  tap: () => void
}

/** Live state for one war: totals, realtime deltas, batching, bot toasts. */
export function useLive(warId: string, side: Side | null): Live {
  const [wars, setWars] = useState<War[]>(DEFAULT_WARS)
  const [totals, setTotals] = useState({ left: 0, right: 0 })
  const [board, setBoard] = useState<BoardRow[]>([])
  const [charges, setCharges] = useState(0)
  const [frozenUntil, setFrozenUntil] = useState(0)
  const [frozenSide, setFrozenSide] = useState<Side | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [verdict, setVerdict] = useState<string | null>(null)
  const [tally, setTally] = useState<Tally | null>(null)
  const frozenRef = useRef(0)
  const [pulse, setPulse] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const pending = useRef({ left: 0, right: 0 })
  const sideRef = useRef(side)
  const chanRef = useRef<RealtimeChannel | null>(null)
  const warsRef = useRef(wars)
  sideRef.current = side
  warsRef.current = wars

  const war = wars.find((w) => w.id === warId) ?? DEFAULT_WARS[0]

  const showBot = useCallback((s: Side) => {
    const w = warsRef.current.find((x) => x.id === warId)
    const label = s === 'left' ? w?.left_label : w?.right_label
    setToast(`Someone on Team ${label ?? s} is a bot 🤖`)
    window.setTimeout(() => setToast(null), 4000)
  }, [warId])

  // reset when switching war
  useEffect(() => {
    setTotals({ left: 0, right: 0 })
    setBoard([])
    setTally(null)
  }, [warId])

  // reconcile with DB
  useEffect(() => {
    if (!hasBackend) return
    let dead = false
    const load = async () => {
      try {
        const [{ data, error }, lb] = await Promise.all([
          supabase.from('wars').select('*'),
          supabase.rpc('leaderboard', { p_war: warId, p_limit: 50 }),
        ])
        try {
          const tl = await supabase.rpc('verdict_tally')
          if (!dead && !tl.error && Array.isArray(tl.data)) {
            const row = (tl.data as { war_id: string; left_wins: number; right_wins: number }[]).find(
              (r) => r.war_id === warId,
            )
            setTally(row ? { left: Number(row.left_wins), right: Number(row.right_wins) } : null)
          } else if (!dead) setTally(null)
        } catch {
          if (!dead) setTally(null)
        }
        if (sideRef.current) {
          const c = await supabase.rpc('my_charge')
          if (!dead && typeof c.data === 'number') setCharges(c.data)
        }
        if (!dead && Array.isArray(lb.data))
          setBoard((lb.data as BoardRow[]).map((r) => ({ ...r, taps: Number(r.taps) })))
        if (error || !data || dead) return
        const rows = (data as War[]).map((r) => ({
          ...r,
          left_total: Number(r.left_total),
          right_total: Number(r.right_total),
        }))
        const merged = DEFAULT_WARS.map((d) => rows.find((r) => r.id === d.id) ?? d)
        setWars(merged)
        const cur = merged.find((w) => w.id === warId)
        if (cur)
          setTotals({
            left: cur.left_total + pending.current.left,
            right: cur.right_total + pending.current.right,
          })
      } catch {
        /* network error: keep showing what we have */
      }
    }
    void load()
    const t = window.setInterval(load, RECONCILE_MS)
    return () => {
      dead = true
      window.clearInterval(t)
    }
  }, [warId])

  // realtime war channel + flush loop
  useEffect(() => {
    if (!hasBackend) return
    const ch = supabase.channel(`war:${warId}`, { config: { broadcast: { self: false } } })
    chanRef.current = ch
    ch.on('broadcast', { event: 'taps' }, ({ payload }) => {
      const p = payload as { side?: Side; n?: number }
      const n = Math.max(0, Math.min(Number(p.n) || 0, 40))
      if (!n || (p.side !== 'left' && p.side !== 'right')) return
      const s = p.side
      setTotals((t) => ({ ...t, [s]: t[s] + n }))
      setPulse((x) => x + 1)
    })
    ch.on('broadcast', { event: 'bot' }, ({ payload }) => {
      const s = (payload as { side?: Side }).side
      if (s === 'left' || s === 'right') showBot(s)
    })
    ch.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'events', filter: `war_id=eq.${warId}` },
      ({ new: ev }) => {
        const e = ev as { actor_nick: string; actor_side: Side; target_side: Side; expires_at: string }
        const ms = Math.min(new Date(e.expires_at).getTime() - Date.now(), 3500)
        if (ms <= 0 && Date.now() - new Date(e.expires_at).getTime() > 5000) return
        const w = warsRef.current.find((x) => x.id === warId)
        const label = e.target_side === 'left' ? w?.left_label : w?.right_label
        setBanner({ text: `❄️ ${e.actor_nick} froze Team ${label ?? e.target_side}!`, side: e.target_side })
        window.setTimeout(() => setBanner(null), 3000)
        setFrozenSide(e.target_side)
        window.setTimeout(() => setFrozenSide(null), Math.max(ms, 1000))
        if (sideRef.current === e.target_side && ms > 0) {
          frozenRef.current = Date.now() + ms
          setFrozenUntil(frozenRef.current)
          navigator.vibrate?.([30, 40, 30])
        }
      },
    )
    ch.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'verdicts' },
      ({ new: v }) => {
        const r = v as { war_id: string; winner_side: Side; left_delta: number; right_delta: number }
        const w = warsRef.current.find((x) => x.id === r.war_id)
        if (!w || (r.winner_side !== 'left' && r.winner_side !== 'right')) return
        const lw = r.winner_side === 'left'
        const win = lw ? w.left_label : w.right_label
        const lose = lw ? w.right_label : w.left_label
        const wd = Number(lw ? r.left_delta : r.right_delta)
        const ld = Number(lw ? r.right_delta : r.left_delta)
        setVerdict(`\u2696\ufe0f VERDICT: ${win} beats ${lose}  (+${wd} to +${ld})`)
        window.setTimeout(() => setVerdict(null), 5000)
      },
    )
    ch.subscribe()

    const send = async (s: Side, n: number, retry: boolean): Promise<void> => {
      try {
        const { data, error } = await supabase.rpc('add_taps', { p_war: warId, p_side: s, p_n: n })
        if (error) {
          if (retry && /auth required/i.test(error.message) && (await ensureSession(true)))
            await send(s, n, false)
          return
        }
        // server is the source of truth: flagged and clipped this batch => announce the bot
        const r = data as { accepted?: number; flagged?: boolean } | null
        if (r?.flagged && (r.accepted ?? n) < n) {
          showBot(s)
          void ch.send({ type: 'broadcast', event: 'bot', payload: { side: s } })
        }
      } catch {
        /* network error: drop this batch */
      }
    }

    const flush = () => {
      for (const s of ['left', 'right'] as Side[]) {
        let n = pending.current[s]
        pending.current[s] = 0
        if (n <= 0) continue
        if (n > MAX_PER_WINDOW) {
          n = MAX_PER_WINDOW
          showBot(s)
          void ch.send({ type: 'broadcast', event: 'bot', payload: { side: s } })
        }
        void send(s, n, true)
        void ch.send({ type: 'broadcast', event: 'taps', payload: { side: s, n } })
      }
    }
    const t = window.setInterval(flush, FLUSH_MS)
    return () => {
      window.clearInterval(t)
      flush()
      chanRef.current = null
      void supabase.removeChannel(ch)
    }
  }, [warId, showBot])

  const tap = useCallback(() => {
    const s = sideRef.current
    if (!s || Date.now() < frozenRef.current) return
    pending.current[s] += 1
    setTotals((t) => ({ ...t, [s]: t[s] + 1 }))
    setPulse((x) => x + 1)
    navigator.vibrate?.(10)
  }, [])

  const freeze = useCallback(async (): Promise<string | null> => {
    const { error } = await supabase.rpc('use_freeze', { p_war: warId })
    if (error) return error.message
    setCharges((c) => Math.max(0, c - 1))
    return null
  }, [warId])

  return { verdict, tally, charges, frozenUntil, frozenSide, banner, freeze, board, war, left: totals.left, right: totals.right, pulse, toast, tap }
}

/** Global presence: count of connected clients. */
export function usePresence(war: string | null, side: Side | null): number {
  const [online, setOnline] = useState(0)
  const chRef = useRef<RealtimeChannel | null>(null)
  const subscribed = useRef(false)

  useEffect(() => {
    if (!hasBackend) return
    const ch = supabase.channel('holy-wars-lobby', { config: { presence: { key: crypto.randomUUID() } } })
    chRef.current = ch
    ch.on('presence', { event: 'sync' }, () => setOnline(Object.keys(ch.presenceState()).length))
    ch.subscribe((status) => {
      subscribed.current = status === 'SUBSCRIBED'
      if (subscribed.current) void ch.track({ war, side })
    })
    return () => {
      subscribed.current = false
      void supabase.removeChannel(ch)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (subscribed.current) void chRef.current?.track({ war, side })
  }, [war, side])

  return online
}
