import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <div role="status" className="grid min-h-screen place-items-center bg-[#f4f2e9] text-sm font-medium text-[#52685b]">Restoring your secure session…</div>
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return children
}
