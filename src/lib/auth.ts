import { useEffect, useState } from 'react'
import { ensureSession, hasBackend, supabase } from './supabase'

/** 'connecting' until sign-in resolves; 'ready' with a session; 'offline' (read-only) if it failed. */
export function useAuth(): 'connecting' | 'ready' | 'offline' {
  const [state, setState] = useState<'connecting' | 'ready' | 'offline'>(hasBackend ? 'connecting' : 'offline')
  useEffect(() => {
    if (!hasBackend) return
    let dead = false
    const attempt = () =>
      ensureSession().then((ok) => {
        if (!dead) setState(ok ? 'ready' : 'offline')
      })
    void attempt()
    // retry periodically while offline (e.g. anonymous sign-ins enabled later)
    const t = window.setInterval(() => {
      setState((s) => {
        if (s === 'offline') void ensureSession(true).then((ok) => !dead && ok && setState('ready'))
        return s
      })
    }, 15000)
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session && !dead) setState('ready')
    })
    return () => {
      dead = true
      window.clearInterval(t)
      data.subscription.unsubscribe()
    }
  }, [])
  return state
}
