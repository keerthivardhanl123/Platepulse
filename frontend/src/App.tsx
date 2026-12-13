import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'

const LandingPage = lazy(() => import('./pages/LandingPage').then((module) => ({ default: module.LandingPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const DemandPlanningPage = lazy(() => import('./pages/DemandPlanningPage').then((module) => ({ default: module.DemandPlanningPage })))
const IntentionsPage = lazy(() => import('./pages/IntentionsPage').then((module) => ({ default: module.IntentionsPage })))
const LeftoversPage = lazy(() => import('./pages/LeftoversPage').then((module) => ({ default: module.LeftoversPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))

function RouteFallback() {
  return <div className="grid min-h-screen place-items-center bg-[#f7f5ef] text-sm text-[#60756a]">Loading PlatePulse…</div>
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/app" element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="planning" element={<DemandPlanningPage />} />
          <Route path="leftovers" element={<LeftoversPage />} />
          <Route path="intentions" element={<IntentionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
