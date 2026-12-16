import { Leaf } from 'lucide-react'

export function Logo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid size-9 place-items-center rounded-xl bg-[#173e31] text-[#b7f34a]">
        <Leaf size={19} strokeWidth={2.2} />
      </span>
      {!compact && <span className={`text-lg font-semibold tracking-tight ${light ? 'text-white' : 'text-[#173e31]'}`}>PlatePulse</span>}
    </span>
  )
}
