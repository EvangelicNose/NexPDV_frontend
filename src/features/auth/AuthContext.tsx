import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { AUTH_SESSION_CHANGED_EVENT, apiRequest, loginRequest, readDefaultEstablishment, readPlatformAdminSession, readSession, saveDefaultEstablishment, savePlatformAdminSession, saveSession, type AuthSession } from '../../lib/api'
import { AuthContext, sessionIdentity, type AuthContextValue } from './auth-context'
import { restoreSession } from '../../lib/api'

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<AuthSession | null>(() => readSession())
  const [restoring, setRestoring] = useState(() => !readSession())
  const identity = useRef(sessionIdentity(session))
  useEffect(() => {
    // saveSession() dispatches this event synchronously for every login, logout, connect-as,
    // impersonation exit and failed refresh, so the cache is dropped before the next render.
    const synchronizeSession = (event: Event) => {
      const next = (event as CustomEvent<AuthSession | null>).detail
      const nextIdentity = sessionIdentity(next)
      if (nextIdentity !== identity.current) {
        identity.current = nextIdentity
        // Cancel first so in-flight requests of the previous identity cannot repopulate the cache.
        void queryClient.cancelQueries()
        queryClient.clear()
      }
      setSession(next)
    }
    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, synchronizeSession)
    return () => window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, synchronizeSession)
  }, [queryClient])
  useEffect(() => {
    if (readSession()) {
      setRestoring(false)
      return
    }
    let active = true
    void restoreSession().finally(() => {
      if (active) setRestoring(false)
    })
    return () => { active = false }
  }, [])
  const currentEstablishment = session?.establishments.find((item) => item.id === session.activeEstablishmentId) ?? session?.establishments[0] ?? null
  const value = useMemo<AuthContextValue>(() => ({
    session,
    currentEstablishment,
    switchEstablishment: (establishmentId, makeDefault = false) => setSession((current) => {
      if (!current?.establishments.some((item) => item.id === establishmentId)) return current
      const updated = { ...current, activeEstablishmentId: establishmentId }
      if (makeDefault && current.company) saveDefaultEstablishment(current.user.id, current.company.id, establishmentId)
      saveSession(updated)
      return updated
    }),
    login: async (input) => {
      const authenticated = await loginRequest(input)
      const defaultId = authenticated.company
        ? readDefaultEstablishment(authenticated.user.id, authenticated.company.id)
        : null
      const hasDefault = Boolean(defaultId && authenticated.establishments.some(item => item.id === defaultId))
      if (defaultId && !hasDefault && authenticated.company) {
        saveDefaultEstablishment(authenticated.user.id, authenticated.company.id, null)
      }
      const resolved = hasDefault ? { ...authenticated, activeEstablishmentId: defaultId! } : authenticated
      saveSession(resolved)
      setSession(resolved)
      return resolved
    },
    connectAs: async (companyId, userId) => {
      if (!session || session.role !== 'PLATFORM_ADMIN') throw new Error('Acesso restrito ao administrador da plataforma.')
      const connected = await apiRequest<AuthSession>('/v1/auth/connect-as', {
        method: 'POST',
        headers: { companyId },
        body: JSON.stringify({ userId }),
      })
      savePlatformAdminSession(session)
      saveSession(connected)
      setSession(connected)
    },
    exitImpersonation: async () => {
      const platformSession = readPlatformAdminSession()
      try {
        const tokens = await apiRequest<Pick<AuthSession, 'accessToken'>>('/v1/auth/impersonation/exit', { method: 'POST' })
        const platformProfile = platformSession ?? await apiRequest<Omit<AuthSession, 'accessToken'>>('/v1/auth/me', {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        })
        const restored = { ...platformProfile, ...tokens, impersonation: undefined }
        saveSession(restored)
        savePlatformAdminSession(null)
        setSession(restored)
      } catch (error) {
        saveSession(null)
        savePlatformAdminSession(null)
        setSession(null)
        throw error
      }
    },
    logout: async () => {
      try { await apiRequest<void>('/v1/auth/logout', { method: 'POST' }) } finally {
        saveSession(null)
        savePlatformAdminSession(null)
        setSession(null)
      }
    },
  }), [session, currentEstablishment])
  return <AuthContext.Provider value={value}>{restoring ? <div role="status" aria-live="polite">Restaurando sessão...</div> : children}</AuthContext.Provider>
}
