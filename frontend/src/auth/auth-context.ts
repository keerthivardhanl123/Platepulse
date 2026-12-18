import { createContext } from 'react'

export type AuthUser = {
  id: number
  name: string
  email: string
  role: 'student' | 'kitchen_staff' | 'campus_admin' | 'ngo_partner'
  campus: { id: number; name: string; code: string } | null
}

export type AuthContextValue = {
  user: AuthUser | null
  isLoading: boolean
  serviceError: string | null
  login: (email: string, password: string, rememberMe: boolean) => Promise<AuthUser>
  register: (name: string, email: string, password: string) => Promise<AuthUser>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
