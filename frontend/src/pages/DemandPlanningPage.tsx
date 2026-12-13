import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { demoDemand, demoMeals } from '../data/demo'
import { Badge, Button, Card } from '../components/ui'

export function DemandPlanningPage() {
  const [refreshCount, setRefreshCount] = useState(0)

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm text-[#71837a]">Planning workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Demand planning</h1><p className="mt-2 text-sm text-[#687c72]">Illustrative preparation quantities based on demo intentions.</p></div>
        <Button onClick={() => setRefreshCount((value) => value + 1)}><RefreshCw size={17} /> Refresh demo data</Button>
      </div>
      <div className="mt-5"><Badge>Demonstration data only</Badge><span className="ml-3 text-xs text-[#71837a]" aria-live="polite">{refreshCount > 0 ? `Demo refresh ${refreshCount} complete` : 'No live ML predictions'}</span></div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Illustrative weekly demand</h2>
          <p className="mt-1 text-sm text-[#6b7d73]">Demo planned and actual meal volumes</p>
          <div className="mt-6 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={demoDemand} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dce4dc" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#71837a', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#71837a', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce4dc' }} />
                <Bar dataKey="planned" fill="#173e31" radius={[5, 5, 0, 0]} />
                <Bar dataKey="actual" fill="#a8d777" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="bg-[#173e31] p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b7f34a]">Planning note</p>
          <h2 className="mt-4 text-2xl font-semibold">Preparation quantities are guides, not forecasts.</h2>
          <p className="mt-4 leading-7 text-[#bad2c5]">This demo illustrates how optional intentions and review inputs could support kitchen planning. It does not represent an ML prediction.</p>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="border-b border-[#e1e7e2] p-5 sm:p-6"><h2 className="text-lg font-semibold">Meal preparation guide</h2><p className="mt-1 text-sm text-[#6b7d73]">Demo quantities for the current lunch window</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[#f7f9f6] text-xs uppercase tracking-[0.12em] text-[#73857c]"><tr><th className="px-6 py-4">Meal</th><th className="px-6 py-4">Intentions</th><th className="px-6 py-4">Preparation guide</th><th className="px-6 py-4">Demo leftovers</th></tr></thead>
            <tbody className="divide-y divide-[#e5ebe6]">{demoMeals.map((meal) => <tr key={meal.name}><td className="px-6 py-4 font-semibold">{meal.name}</td><td className="px-6 py-4 text-[#65786e]">{meal.intention}</td><td className="px-6 py-4 text-[#65786e]">{meal.guide}</td><td className="px-6 py-4 text-[#65786e]">{meal.leftovers} kg</td></tr>)}</tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
