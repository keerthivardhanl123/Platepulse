import { ArrowDownRight, ShieldCheck, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from './Logo'

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#f4f2e9] lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(28rem,.95fr)]">
      <aside className="relative hidden min-h-screen overflow-hidden bg-[#153a2d] px-10 py-9 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div className="pointer-events-none absolute -right-36 -top-32 size-[32rem] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-20 -top-16 size-[25rem] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -bottom-48 -left-28 size-[30rem] rounded-full bg-[#b7f34a]/10 blur-3xl" />

        <Link to="/" aria-label="PlatePulse home" className="relative z-10 w-fit">
          <Logo light />
        </Link>

        <div className="relative z-10 max-w-2xl py-12">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold tracking-wide text-[#d3e2d7]">
            <Sparkles size={14} className="text-[#b7f34a]" /> Thoughtful campus dining
          </span>
          <h1 className="mt-7 text-5xl font-semibold leading-[1.05] tracking-[-0.045em] xl:text-6xl">
            A clearer view of every meal.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-[#d2e0d6]">
            Bring meal intentions, preparation guides, and surplus reviews into one calm workspace for your dining team.
          </p>

          <div className="mt-12 grid max-w-lg grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-3 text-xs font-medium text-[#d2e0d6]">
            <span className="rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-center">Intentions</span>
            <ArrowDownRight size={15} className="text-[#b7f34a]" aria-hidden="true" />
            <span className="rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-center">Preparation</span>
            <ArrowDownRight size={15} className="text-[#b7f34a]" aria-hidden="true" />
            <span className="rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-center">Recovery</span>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3 text-sm text-[#d2e0d6]">
          <ShieldCheck size={18} className="text-[#b7f34a]" aria-hidden="true" />
          <span>Accounts are protected with secure, server-managed sessions.</span>
        </div>
      </aside>

      <section className="relative flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:items-center lg:justify-center lg:px-10 lg:py-12">
        <div className="flex items-center justify-between lg:absolute lg:left-10 lg:right-10 lg:top-8">
          <Link to="/" aria-label="PlatePulse home" className="lg:hidden">
            <Logo />
          </Link>
          <Link to="/demo" className="ml-auto rounded-lg px-3 py-2 text-sm font-medium text-[#53685c] hover:bg-white/70 hover:text-[#173e31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64]">
            Preview demo
          </Link>
        </div>
        <div className="mx-auto w-full max-w-[440px] py-10 lg:py-16">
          {children}
        </div>
        <p className="mt-auto text-center text-xs text-[#78877d] lg:absolute lg:bottom-7 lg:left-0 lg:right-0">
          PlatePulse · Calm, considered food planning
        </p>
      </section>
    </main>
  )
}
