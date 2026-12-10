import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const hasBackend = Boolean(url && key)

// Fall back to placeholders so the UI still renders (with zeros) when env is missing.
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key')

let signingIn: Promise<boolean> | null = null

/** Ensure an (anonymous) session exists. Resolves false if sign-in is unavailable; never throws. */
export function ensureSession(force = false): Promise<boolean> {
  if (!hasBackend) return Promise.resolve(false)
  if (signingIn && !force) return signingIn
  signingIn = (async () => {
    try {
      if (!force) {
        const { data } = await supabase.auth.getSession()
        if (data.session) return true
      } else {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      }
      const { data, error } = await supabase.auth.signInAnonymously()
      return !error && Boolean(data.session)
    } catch {
      return false
    }
  })()
  return signingIn
}
