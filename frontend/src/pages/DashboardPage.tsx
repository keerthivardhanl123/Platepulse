import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowUpRight, CalendarDays, Leaf, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { demoActivity, demoDemand, demoKpis, demoRecovery } from '../data/demo'
import { Badge, Card, KpiCard } from '../components/ui'

export function DashboardPage() {
  const [chartMode, setChartMode] = useState<'planned' | 'actual'>('planned')

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#6a7d72]">Monday, 14 December</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#153a2d]">Good morning, Dining Team.</h1>
          <p className="mt-2 text-sm text-[#687c72]">Here is your illustrative planning overview for today.</p>
        </div>
        <Link to="/app/intentions" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#b7f34a] px-5 text-sm font-semibold text-[#12382c] hover:bg-[#c5fa63]">
          <Plus size={17} /> Add meal intention
        </Link>
      </div>

      <div className="mt-7 flex items-center gap-3">
        <Badge>Demonstration data</Badge>
        <span className="text-xs text-[#71837a]">No live ML predictions</span>
      </div>

      <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key metrics">
        {demoKpis.map((kpi, index) => <KpiCard key={kpi.label} kpi={kpi} delay={index * 0.06} />)}
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_.5fr]">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Weekly demand view</h2>
              <p className="mt-1 text-sm text-[#6b7d73]">Illustrative planned versus actual meals</p>
            </div>
            <div className="flex rounded-xl bg-[#f1f5f1] p-1">
              {(['planned', 'actual'] as const).map((mode) => (
                <button key={mode} type="button" onClick={() => setChartMode(mode)} className={`rounded-lg px-3 py-2 text-xs font-semibold capitalize ${chartMode === mode ? 'bg-white text-[#173e31] shadow-sm' : 'text-[#728078]'}`}>
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-6 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={demoDemand}>
                <defs><linearGradient id="demandFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#67a860" stopOpacity={0.28} /><stop offset="95%" stopColor="#67a860" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dce4dc" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#71837a', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#71837a', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce4dc' }} />
                <Area type="monotone" dataKey={chartMode} stroke="#4f7d43" strokeWidth={3} fill="url(#demandFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Surplus recovery</h2>
          <p className="mt-1 text-sm text-[#6b7d73]">Illustrative recovery status</p>
          <div className="mt-5 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={demoRecovery} dataKey="value" innerRadius={58} outerRadius={80} paddingAngle={4}>
                  {demoRecovery.map((entry, index) => <Cell key={entry.name} fill={index === 0 ? '#67a860' : '#dce4dc'} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-6 text-xs text-[#65786e]">
            <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#67a860]" />Recovered 68%</span>
            <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#dce4dc]" />Available 32%</span>
          </div>
        </Card>
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div><h2 className="text-lg font-semibold">Recent activity</h2><p className="mt-1 text-sm text-[#6b7d73]">Demo workspace events</p></div>
            <CalendarDays size={20} className="text-[#728078]" />
          </div>
          <div className="mt-5 divide-y divide-[#e3e9e4]">
            {demoActivity.map((item) => (
              <div key={item.title} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-lg bg-[#eef7e8] text-[#4f7d43]"><Leaf size={15} /></span>
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-[#71837a]">{item.detail}</p></div>
                <span className="shrink-0 text-xs text-[#84958c]">{item.time}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col justify-between bg-[#173e31] p-6 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b7f34a]">Next action</p>
            <h2 className="mt-4 text-2xl font-semibold">Review the lunch preparation guide</h2>
            <p className="mt-3 leading-7 text-[#bad2c5]">Check the illustrative quantities before the kitchen preparation window opens.</p>
          </div>
          <Link to="/app/planning" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-[#b7f34a]">Open demand planning <ArrowUpRight size={17} /></Link>
        </Card>
      </section>
    </div>
  )
}
