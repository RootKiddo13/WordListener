import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Provider, Session, User } from '@supabase/supabase-js'
import { getPublicSiteUrl } from '../lib/site-url'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'

type OAuthProvider = Extract<Provider, 'google' | 'github' | 'x'>

type AuthContextValue = {
  user: User | null
  session: Session | null
  loading: boolean
  configured: boolean
  signInWithEmail: (email: string, password: string) => Promise<string | null>
  signUpWithEmail: (email: string, password: string) => Promise<string | null>
  signInWithOAuth: (provider: OAuthProvider) => Promise<string | null>
  signOut: () => Promise<void>
}
const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const configured = isSupabaseConfigured()
  const supabase = getSupabaseClient()

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let mounted = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.subscription.unsubscribe()
    }
  }, [supabase])

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    session,
    loading,
    configured,
    signInWithEmail: async (email, password) => {
      if (!supabase) return 'auth.notConfigured'
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return error ? error.message : null
    },
    signUpWithEmail: async (email, password) => {
      if (!supabase) return 'auth.notConfigured'
      const redirectTo = `${getPublicSiteUrl()}/`
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectTo },
      })
      return error ? error.message : null
    },
    signInWithOAuth: async (provider) => {
      if (!supabase) return 'auth.notConfigured'
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${getPublicSiteUrl()}/` },
      })
      return error ? error.message : null
    },
    signOut: async () => {
      if (!supabase) return
      await supabase.auth.signOut()
    },
  }), [configured, loading, session, supabase])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
