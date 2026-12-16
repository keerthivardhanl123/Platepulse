import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, BarChart3, Leaf, ShieldCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/Logo'

const features = [
  { icon: BarChart3, title: 'Demand clarity', text: 'Turn optional meal intentions into a clear preparation guide.' },
  { icon: Leaf, title: 'Waste prevention', text: 'Plan quantities thoughtfully and track where food remains.' },
  { icon: ShieldCheck, title: 'Safe recovery', text: 'Support structured surplus recovery with visible review steps.' },
]

export function LandingPage() {
  const reducedMotion = useReducedMotion()

  return (
    <div className="min-h-screen overflow-hidden bg-[#f7f5ef] text-[#15382d]">
      <header className="sticky top-0 z-30 border-b border-[#e1e6dd]/80 bg-[#f7f5ef]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <Link to="/" aria-label="PlatePulse home"><Logo /></Link>
        <nav className="hidden items-center gap-8 text-sm font-medium text-[#50675b] md:flex" aria-label="Landing navigation">
          <a href="#features" className="hover:text-[#15382d]">Platform</a>
          <a href="#principles" className="hover:text-[#15382d]">Principles</a>
          <Link to="/demo" className="hover:text-[#15382d]">Demo dashboard</Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="inline-flex min-h-10 items-center rounded-lg px-2 text-xs font-semibold text-[#385548] hover:bg-white sm:px-3 sm:text-sm">Sign in</Link>
          <Link to="/register" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#173e31] px-3 text-xs font-semibold text-white shadow-sm hover:bg-[#225745] sm:px-4 sm:text-sm">
            <span className="sm:hidden">Join</span><span className="hidden sm:inline">Create account</span><ArrowRight size={15} />
          </Link>
        </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-14 overflow-x-clip px-5 py-16 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-24">
          <motion.div initial={reducedMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#d6dfd2] bg-white px-3 py-1.5 text-xs font-semibold text-[#4f755e]">
              <Sparkles size={14} /> Smarter food planning for campuses
            </span>
            <h1 className="mt-7 max-w-3xl text-5xl font-semibold leading-[1.03] tracking-[-0.045em] text-[#12372c] sm:text-6xl lg:text-7xl">
              Plan thoughtfully.<br /><span className="text-[#5f984a]">Prevent waste.</span><br />Serve better.
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#5d7167]">
              PlatePulse helps campus dining teams turn optional meal intentions into thoughtful preparation guides, leftover tracking, and safer surplus recovery.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link to="/demo" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#b7f34a] px-6 text-sm font-semibold text-[#12382c] shadow-[0_8px_24px_rgba(80,125,67,.16)] hover:bg-[#c5fa63]">
                Explore the demo <ArrowRight size={17} />
              </Link>
              <Link to="/register" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#ced8d1] bg-white px-6 text-sm font-semibold text-[#173c31] hover:bg-[#f4f7f4]">
                Create account
              </Link>
              <a href="#features" className="inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-sm font-semibold text-[#456150] hover:bg-white/70">
                See how it works
              </a>
            </div>
            <p className="mt-5 text-xs text-[#778980]">Demonstration workspace · Illustrative data · No live predictions</p>
          </motion.div>

          <motion.div initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.12, duration: 0.65 }} className="relative">
            <div className="absolute -inset-8 rounded-full bg-[#dfe9d6]/70 blur-3xl" />
            <div className="relative rounded-[2rem] border border-[#dce4dc] bg-white p-5 shadow-[0_28px_80px_rgba(23,51,39,.12)]">
              <div className="flex items-center justify-between">
                <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#789085]">Weekly overview</p><p className="mt-1 text-lg font-semibold">Demand planning</p></div>
                <span className="rounded-full bg-[#eef7e8] px-3 py-1 text-xs font-semibold text-[#4f7d43]">Demo</span>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                {[['486', 'Intentions'], ['512', 'Prep guide'], ['76 kg', 'Food saved'], ['68%', 'Recovered']].map(([value, label]) => (
                  <div key={label} className="rounded-2xl bg-[#f5f7f2] p-4">
                    <p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[#6b7d73]">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-2xl bg-[#173e31] p-5 text-white">
                <p className="text-xs text-[#bad2c5]">Illustrative preparation guide</p>
                <p className="mt-2 text-3xl font-semibold">512 meals</p>
                <div className="mt-5 h-2 rounded-full bg-white/15"><div className="h-2 w-[78%] rounded-full bg-[#b7f34a]" /></div>
                <p className="mt-3 text-xs text-[#bad2c5]">Based on demonstration inputs only</p>
              </div>
            </div>
          </motion.div>
        </section>

        <section id="features" className="border-y border-[#dde3dc] bg-white py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#5f984a]">A calmer way to plan</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-tight">One clear view from intention to recovery.</h2>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {features.map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl border border-[#dde5de] p-6">
                  <span className="grid size-11 place-items-center rounded-xl bg-[#eef7e8] text-[#4f7d43]"><Icon size={21} /></span>
                  <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 leading-7 text-[#65786e]">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="principles" className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
          <div className="rounded-[2rem] bg-[#173e31] px-6 py-10 text-white sm:px-10 lg:flex lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#b7f34a]">Built around the real workflow</p>
              <h2 className="mt-4 text-3xl font-semibold">Students indicate intentions. Dining teams plan with confidence.</h2>
              <p className="mt-4 leading-7 text-[#bad2c5]">No ordering, payment, or meal reservation. PlatePulse supports planning, leftovers, and safe surplus recovery.</p>
            </div>
            <Link to="/register" className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#b7f34a] px-6 text-sm font-semibold text-[#12382c] hover:bg-[#c5fa63] lg:mt-0">
              Create an account <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
