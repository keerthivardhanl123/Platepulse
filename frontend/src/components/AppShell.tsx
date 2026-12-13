import { AnimatePresence, motion } from 'motion/react'
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  Settings,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from './Logo'

const navItems = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/planning', label: 'Demand planning', icon: BarChart3 },
  { to: '/app/leftovers', label: 'Leftovers', icon: UtensilsCrossed },
  { to: '/app/intentions', label: 'Meal intentions', icon: ClipboardCheck },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const location = useLocation()

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-20 items-center justify-between px-5">
        <Logo compact={collapsed} />
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          className="hidden size-9 place-items-center rounded-lg text-[#60756a] hover:bg-[#edf3ee] lg:grid"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
        <button type="button" onClick={() => setMobileOpen(false)} className="grid size-9 place-items-center rounded-lg lg:hidden" aria-label="Close navigation">
          <X size={20} />
        </button>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Application">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                isActive ? 'bg-[#173e31] text-white' : 'text-[#60756a] hover:bg-[#edf3ee] hover:text-[#173e31]'
              } ${collapsed ? 'lg:justify-center' : ''}`
            }
          >
            <Icon size={19} />
            <span className={collapsed ? 'lg:hidden' : ''}>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="m-4 rounded-2xl bg-[#eef7e8] p-4">
        <p className={`text-xs font-semibold uppercase tracking-[0.16em] text-[#4f7d43] ${collapsed ? 'lg:hidden' : ''}`}>Demo workspace</p>
        <p className={`mt-2 text-sm leading-5 text-[#4f6458] ${collapsed ? 'lg:hidden' : ''}`}>Illustrative data only. No live ML predictions.</p>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f4f6f1] text-[#18382e]">
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-[#dce4dc] bg-white transition-[width] lg:block ${collapsed ? 'w-[88px]' : 'w-[248px]'}`}>
        {sidebar}
      </aside>
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-[#10271f]/40 lg:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="fixed inset-y-0 left-0 z-50 w-[280px] bg-white lg:hidden"
            >
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={`transition-[padding] ${collapsed ? 'lg:pl-[88px]' : 'lg:pl-[248px]'}`}>
        <header className="sticky top-0 z-30 flex h-20 items-center gap-4 border-b border-[#dce4dc] bg-[#f4f6f1]/90 px-4 backdrop-blur-xl sm:px-7">
          <button type="button" onClick={() => setMobileOpen(true)} className="grid size-10 place-items-center rounded-xl border border-[#dce4dc] bg-white lg:hidden" aria-label="Open navigation">
            <Menu size={20} />
          </button>
          <div className="flex-1">
            <label htmlFor="workspace-search" className="sr-only">Search workspace</label>
            <input id="workspace-search" type="search" placeholder="Search workspace" className="h-10 w-full max-w-md rounded-xl border border-[#dce4dc] bg-white px-4 text-sm outline-none focus:border-[#7aa283]" />
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotificationsOpen((value) => !value)}
              aria-expanded={notificationsOpen}
              className="grid size-10 place-items-center rounded-xl border border-[#dce4dc] bg-white text-[#60756a]"
              aria-label="Toggle notifications"
            >
              <Bell size={18} />
            </button>
            {notificationsOpen && (
              <div className="absolute right-0 top-12 w-72 rounded-2xl border border-[#dce4dc] bg-white p-4 shadow-xl">
                <p className="text-sm font-semibold">Demo notifications</p>
                <p className="mt-2 text-sm leading-5 text-[#65786e]">The weekly intention window is ready to review.</p>
              </div>
            )}
          </div>
          <div className="grid size-10 place-items-center rounded-full bg-[#173e31] text-sm font-semibold text-white">PP</div>
        </header>
        <main className="p-4 sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}
