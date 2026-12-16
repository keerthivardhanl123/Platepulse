import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authGet, authPost, getCsrfToken } from '../services/api'
import { AuthContext, type AuthUser } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [serviceError, setServiceError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function restoreSession() {
      try {
        await getCsrfToken()
        const response = await authGet<{ user: AuthUser | null }>('/api/auth/me/')
        if (active) setUser(response.user)
      } catch (error) {
        if (!active) return
        setServiceError(error instanceof Error ? error.message : 'The account service is unavailable. You can still explore the public demo.')
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void restoreSession()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    const response = await authPost<{ user: AuthUser }>('/api/auth/login/', { email, password, rememberMe })
    setUser(response.user)
    setServiceError(null)
    return response.user
  }, [])

  const register = useCallback(async (name: string, email: string, password: string) => {
    const response = await authPost<{ user: AuthUser }>('/api/auth/register/', { name, email, password })
    setUser(response.user)
    setServiceError(null)
    return response.user
  }, [])

  const logout = useCallback(async () => {
    await authPost<{ message: string }>('/api/auth/logout/', {})
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, isLoading, serviceError, login, register, logout }),
    [user, isLoading, serviceError, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
