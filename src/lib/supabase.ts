import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const hasBackend = Boolean(url && key)

// Fall back to placeholders so the UI still renders (with zeros) when env is missing.
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key')
