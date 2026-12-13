import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { motion } from 'motion/react'
import type { Kpi } from '../data/demo'

type CardProps = {
  children: ReactNode
  className?: string
}

export function Card({ children, className = '' }: CardProps) {
  return <div className={`rounded-2xl border border-[#dce4dc] bg-white shadow-[0_12px_34px_rgba(23,51,39,0.07)] ${className}`}>{children}</div>
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
}

export function Button({ variant = 'primary', className = '', children, ...props }: ButtonProps) {
  const styles = variant === 'primary'
    ? 'bg-[#b7f34a] text-[#12382c] hover:bg-[#c5fa63]'
    : 'border border-[#c9d5cc] bg-white text-[#173c31] hover:bg-[#f3f7f3]'

  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64] ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-full bg-[#eef7e8] px-3 py-1 text-xs font-semibold text-[#32604a]">{children}</span>
}

export function AnimatedCounter({ value, suffix = '' }: { value: number; suffix?: string }) {
  return (
    <motion.span
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      {value.toLocaleString()}
      {suffix}
    </motion.span>
  )
}

export function KpiCard({ kpi, delay }: { kpi: Kpi; delay: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
    >
      <Card className="p-5">
        <p className="text-sm font-medium text-[#62756b]">{kpi.label}</p>
        <p className="mt-3 text-3xl font-semibold tracking-tight text-[#153a2d]">
          <AnimatedCounter value={kpi.value} suffix={kpi.suffix} />
        </p>
        <p className={`mt-2 text-xs font-medium ${kpi.intent === 'positive' ? 'text-[#4f7d43]' : 'text-[#75877d]'}`}>
          {kpi.change}
        </p>
      </Card>
    </motion.div>
  )
}
