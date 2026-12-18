import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  UtensilsCrossed,
  X,
  HandHeart,
} from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from './Logo'
import { useAuth } from '../auth/useAuth'

export function AppShell({ demo = false }: { demo?: boolean }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const basePath = demo ? '/demo' : '/app'
  const reduceMotion = useReducedMotion()
  const notificationRef = useRef<HTMLDivElement>(null)
  const notificationButtonRef = useRef<HTMLButtonElement>(null)
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const accountRef = useRef<HTMLDivElement>(null)
  const accountButtonRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const navItems = [
    { to: basePath, label: 'Overview', icon: LayoutDashboard, end: true },
    { to: `${basePath}/planning`, label: 'Demand planning', icon: BarChart3 },
    ...(!demo && user?.role === 'student' ? [] : [{ to: `${basePath}/leftovers`, label: 'Kitchen operations', icon: UtensilsCrossed }]),
    { to: `${basePath}/intentions`, label: 'Meal intentions', icon: ClipboardCheck },
    ...(!demo && user?.role === 'student' ? [] : [{ to: `${basePath}/recovery`, label: user?.role === 'ngo_partner' ? 'NGO recovery' : 'Surplus recovery', icon: HandHeart }]),
    { to: `${basePath}/settings`, label: 'Settings', icon: Settings },
  ]

  useEffect(() => {
    if (!notificationsOpen) return

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !notificationRef.current?.contains(event.target)) {
        setNotificationsOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [notificationsOpen])

  useEffect(() => {
    if (!accountOpen) return

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !accountRef.current?.contains(event.target)) {
        setAccountOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [accountOpen])

  useEffect(() => {
    if (!searchOpen) return

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target)) {
        setSearchOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [searchOpen])

  useEffect(() => {
    if (!notificationsOpen && !mobileOpen && !accountOpen) return

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (notificationsOpen) {
        setNotificationsOpen(false)
        notificationButtonRef.current?.focus()
      }
      if (mobileOpen) {
        setMobileOpen(false)
        mobileMenuButtonRef.current?.focus()
      }
      if (accountOpen) {
        setAccountOpen(false)
        accountButtonRef.current?.focus()
      }
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [accountOpen, mobileOpen, notificationsOpen])

  async function signOut() {
    setSignOutError(null)
    try {
      await logout()
      setAccountOpen(false)
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out. Please try again.')
    }
  }

  const matchingPages = navItems.filter(({ label }) => label.toLowerCase().includes(searchQuery.trim().toLowerCase()))

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setSearchOpen(false)
    } else if (event.key === 'ArrowDown' && matchingPages[0]) {
      event.preventDefault()
      searchRef.current?.querySelector<HTMLAnchorElement>('[data-search-result]')?.focus()
    } else if (event.key === 'Enter' && matchingPages[0]) {
      event.preventDefault()
      navigate(matchingPages[0].to)
      setSearchQuery('')
      setSearchOpen(false)
    }
  }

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
              } ${collapsed ? 'lg:justify-center' : ''} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64]`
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
      <a href="#main-content" className="sr-only z-[60] rounded-lg bg-white px-4 py-3 font-semibold text-[#173e31] shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to main content
      </a>
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-[#dce4dc] bg-white transition-[width] lg:block ${collapsed ? 'w-[88px]' : 'w-[248px]'}`}>
        {sidebar}
      </aside>
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.2 }}
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-[#10271f]/40 lg:hidden"
            />
            <motion.aside
              initial={reduceMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={reduceMotion ? { x: 0 } : { x: '-100%' }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', damping: 26, stiffness: 260 }}
              className="fixed inset-y-0 left-0 z-50 w-[280px] bg-white lg:hidden"
            >
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={`transition-[padding] ${collapsed ? 'lg:pl-[88px]' : 'lg:pl-[248px]'}`}>
        <header className="sticky top-0 z-30 flex h-20 items-center gap-4 border-b border-[#dce4dc] bg-[#f4f6f1]/90 px-4 backdrop-blur-xl sm:px-7">
          <button ref={mobileMenuButtonRef} type="button" onClick={() => setMobileOpen(true)} className="grid size-10 place-items-center rounded-xl border border-[#dce4dc] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64] lg:hidden" aria-label="Open navigation">
            <Menu size={20} />
          </button>
          <div ref={searchRef} className="relative flex-1">
            <label htmlFor="workspace-search" className="sr-only">Search pages</label>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#84948a]" aria-hidden="true" />
            <input
              id="workspace-search"
              type="search"
              aria-label="Search pages"
              aria-controls="workspace-search-results"
              autoComplete="off"
              value={searchQuery}
              onChange={(event) => { setSearchQuery(event.target.value); setSearchOpen(true) }}
              onFocus={() => { if (searchQuery.trim()) setSearchOpen(true) }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search pages"
              className="h-10 w-full max-w-md rounded-xl border border-[#dce4dc] bg-white pl-10 pr-4 text-sm outline-none focus:border-[#7aa283]"
            />
            <section id="workspace-search-results" aria-label="Page search results" hidden={!searchOpen || !searchQuery.trim()} className="absolute left-0 top-12 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-[#dce4dc] bg-white p-2 shadow-xl">
              {matchingPages.length ? (
                <ul>
                  {matchingPages.map(({ to, label, icon: Icon }) => (
                    <li key={to}>
                      <Link
                        to={to}
                        data-search-result
                        onClick={() => { setSearchQuery(''); setSearchOpen(false) }}
                        className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-[#52685b] hover:bg-[#f1f5f1] hover:text-[#173e31]"
                      >
                        <Icon size={17} aria-hidden="true" /> {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-3 py-3 text-sm text-[#71837a]">No matching pages.</p>}
            </section>
          </div>
          <div ref={notificationRef} className="relative">
            <button
              ref={notificationButtonRef}
              type="button"
              onClick={() => { setAccountOpen(false); setNotificationsOpen((value) => !value) }}
              aria-expanded={notificationsOpen}
              aria-controls="notifications-panel"
              className="grid size-10 place-items-center rounded-xl border border-[#dce4dc] bg-white text-[#60756a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64]"
              aria-label="Notifications"
            >
              <Bell size={18} />
            </button>
            <section id="notifications-panel" role="region" aria-label="Demo notifications" hidden={!notificationsOpen} className="absolute right-0 top-12 z-50 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-[#dce4dc] bg-white p-4 shadow-xl">
              <p className="text-sm font-semibold">Demo notifications</p>
              <p className="mt-2 text-sm leading-5 text-[#52685b]">The weekly intention window is ready to review.</p>
            </section>
          </div>
          <div ref={accountRef} className="relative">
            <button
              ref={accountButtonRef}
              type="button"
              onClick={() => { setNotificationsOpen(false); setAccountOpen((value) => !value) }}
              aria-expanded={accountOpen}
              aria-controls="account-panel"
              aria-label={user ? `Account menu for ${user.name}` : 'Account menu'}
              className="grid size-10 place-items-center rounded-full bg-[#173e31] text-xs font-semibold text-white ring-2 ring-white transition hover:bg-[#225745] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64]"
            >
              {user ? user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() : 'PP'}
            </button>
            <section id="account-panel" role="region" aria-label="Account options" hidden={!accountOpen} className="absolute right-0 top-12 z-50 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[#dce4dc] bg-white p-4 shadow-xl">
              {user ? (
                <>
                  <p className="font-semibold text-[#173e31]">{user.name}</p>
                  <p className="mt-1 break-all text-xs text-[#71837a]">{user.email}</p>
                  <div className="my-4 border-t border-[#e5ebe6]" />
                  <Link to={`${basePath}/settings`} onClick={() => setAccountOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-[#52685b] hover:bg-[#f1f5f1]">Workspace settings</Link>
                  {signOutError && <p role="alert" className="mt-3 text-xs text-[#9c4438]">{signOutError}</p>}
                  <button type="button" onClick={() => void signOut()} className="mt-2 inline-flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[#8a4439] hover:bg-[#fff4f1]">
                    <LogOut size={16} aria-hidden="true" /> Sign out
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-[#173e31]">Browsing the public demo</p>
                  <p className="mt-1 text-xs leading-5 text-[#71837a]">Sign in to open your account workspace.</p>
                  <div className="mt-4 flex gap-2">
                    <Link to="/login" onClick={() => setAccountOpen(false)} className="flex-1 rounded-lg border border-[#dce4dc] px-3 py-2 text-center text-sm font-semibold text-[#173e31] hover:bg-[#f1f5f1]">Sign in</Link>
                    <Link to="/register" onClick={() => setAccountOpen(false)} className="flex-1 rounded-lg bg-[#173e31] px-3 py-2 text-center text-sm font-semibold text-white hover:bg-[#225745]">Create account</Link>
                  </div>
                </>
              )}
            </section>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="p-4 focus:outline-none sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduceMotion ? 0 : 0.22 }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}
