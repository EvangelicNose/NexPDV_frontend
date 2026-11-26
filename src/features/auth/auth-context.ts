import { createContext, useContext } from 'react'
import type { AuthSession } from '../../lib/api'

export type AuthContextValue = {
  session: AuthSession | null
  currentEstablishment: AuthSession['establishments'][number] | null
  switchEstablishment: (establishmentId: string, makeDefault?: boolean) => void
  login: (input: { email: string; password: string; companyId?: string }) => Promise<AuthSession>
  connectAs: (companyId: string, userId: string) => Promise<void>
  exitImpersonation: () => Promise<void>
  logout: () => Promise<void>
}

/**
 * Who the cached server data belongs to. Switching establishment keeps the identity, because
 * those queries are keyed by establishment; any other change means another tenant or user.
 */
export const sessionIdentity = (session: AuthSession | null) =>
  session
    ? [session.user.id, session.company?.id ?? '', session.role, session.impersonation?.platformAdminUserId ?? ''].join(':')
    : ''

export const AuthContext = createContext<AuthContextValue | null>(null)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth precisa estar dentro de AuthProvider')
  return context
}
