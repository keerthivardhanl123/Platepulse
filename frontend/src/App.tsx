import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ProtectedRoute } from './components/ProtectedRoute'

const LandingPage = lazy(() => import('./pages/LandingPage').then((module) => ({ default: module.LandingPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const DemandPlanningPage = lazy(() => import('./pages/DemandPlanningPage').then((module) => ({ default: module.DemandPlanningPage })))
const IntentionsPage = lazy(() => import('./pages/IntentionsPage').then((module) => ({ default: module.IntentionsPage })))
const LeftoversPage = lazy(() => import('./pages/LeftoversPage').then((module) => ({ default: module.LeftoversPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const RecoveryPage = lazy(() => import('./pages/RecoveryPage').then((module) => ({ default: module.RecoveryPage })))
const NgoRegisterPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.NgoRegisterPage })))
const LoginPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.RegisterPage })))
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.ResetPasswordPage })))

function RouteFallback() {
  return <div className="grid min-h-screen place-items-center bg-[#f7f5ef] text-sm text-[#60756a]">Loading PlatePulse…</div>
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:uid/:token" element={<ResetPasswordPage />} />
        <Route path="/ngo/register" element={<NgoRegisterPage />} />
        <Route path="/app" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
          <Route index element={<DashboardPage />} />
          <Route path="planning" element={<DemandPlanningPage />} />
          <Route path="leftovers" element={<LeftoversPage />} />
          <Route path="intentions" element={<IntentionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="recovery" element={<RecoveryPage />} />
        </Route>
        <Route path="/demo" element={<AppShell demo />}>
          <Route index element={<DashboardPage />} />
          <Route path="planning" element={<DemandPlanningPage />} />
          <Route path="leftovers" element={<LeftoversPage />} />
          <Route path="intentions" element={<IntentionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="recovery" element={<RecoveryPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
