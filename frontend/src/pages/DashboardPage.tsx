import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowUpRight, CalendarDays, Leaf } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { demoActivity, demoDemand, demoKpis, demoMeals, demoRecovery } from '../data/demo'
import { Badge, Card, KpiCard } from '../components/ui'
import {
  operationsApi,
  type ConsumptionRecord,
  type MealIntentionAggregate,
  type ProductionRecord,
  type WasteRecord,
} from '../services/api'

export function DashboardPage() {
  const { user } = useAuth()
  const location = useLocation()
  const isDemo = location.pathname.startsWith('/demo')
  const [chartMode, setChartMode] = useState<'planned' | 'actual'>('planned')
  const [loading, setLoading] = useState(!isDemo)
  const [error, setError] = useState('')
  const [production, setProduction] = useState<ProductionRecord[]>([])
  const [consumption, setConsumption] = useState<ConsumptionRecord[]>([])
  const [waste, setWaste] = useState<WasteRecord[]>([])
  const [intentions, setIntentions] = useState<MealIntentionAggregate[]>([])

  useEffect(() => {
    if (isDemo || !user) {
      return
    }
    let active = true
    async function loadActualData() {
      setLoading(true)
      setError('')
      try {
        const [prepared, served, wasteRows, intentionRows] = await Promise.all([
          operationsApi.production.list(),
          operationsApi.consumption.list(),
          operationsApi.waste.list(),
          operationsApi.intentions.list(),
        ])
        if (!active) return
        setProduction(prepared)
        setConsumption(served)
        setWaste(wasteRows)
        setIntentions(intentionRows as MealIntentionAggregate[])
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load dashboard measurements.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadActualData()
    return () => { active = false }
  }, [isDemo, user])

  const totalPrepared = production.reduce((sum, row) => sum + Number(row.food_prepared_kg), 0)
  const totalServed = consumption.reduce((sum, row) => sum + Number(row.food_served_kg), 0)
  const totalSurplus = waste.reduce((sum, row) => sum + Number(row.unserved_surplus_kg), 0)
  const totalPlateWaste = waste.reduce((sum, row) => sum + Number(row.plate_waste_kg), 0)
  const totalIntentions = intentions.reduce((sum, row) => sum + row.total_count, 0)

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#6a7d72]">
            {new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#153a2d]">{user ? `Welcome, ${user.name}.` : 'Good morning, Dining Team.'}</h1>
          <p className="mt-2 text-sm text-[#687c72]">{isDemo ? 'Here is your illustrative planning overview for today.' : `Campus operational overview${user?.campus ? ` · ${user.campus.name}` : ''}.`}</p>
        </div>
        <Link to="planning" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#b7f34a] px-5 text-sm font-semibold text-[#12382c] hover:bg-[#c5fa63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64]">
          Review preparation guide <ArrowUpRight size={17} />
        </Link>
      </div>

      <div className="mt-7 flex items-center gap-3">
        <Badge>{isDemo ? 'Demonstration data' : 'Database measurements'}</Badge>
        <span className="text-xs text-[#71837a]">{isDemo ? 'Illustrative sample only · no live ML predictions' : 'Actual API records · no ML predictions'}</span>
      </div>

      {isDemo ? (
        <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Demonstration key metrics">
          {demoKpis.map((kpi, index) => <KpiCard key={kpi.label} kpi={kpi} delay={index * 0.06} />)}
        </section>
      ) : loading ? (
        <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading operational metrics">
          {[1, 2, 3, 4].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl bg-[#e6ece7]" />)}
        </section>
      ) : (
        <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Actual key metrics">
          {[
            ['Prepared', `${totalPrepared.toFixed(3)} kg`, 'All recorded production'],
            ['Served', `${totalServed.toFixed(3)} kg`, 'All recorded consumption'],
            ['Unserved surplus', `${totalSurplus.toFixed(3)} kg`, 'All recorded waste entries'],
            ['Intentions', totalIntentions.toLocaleString('en-IN'), 'Aggregated meal intent entries'],
          ].map(([label, value, period]) => (
            <Card key={label} className="p-5">
              <p className="text-sm font-medium text-[#62756b]">{label}</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight text-[#153a2d]">{value}</p>
              <p className="mt-2 text-xs text-[#71837a]">{period}</p>
            </Card>
          ))}
        </section>
      )}
      {error && <p role="alert" className="mt-5 rounded-xl border border-[#e9cbc5] bg-[#fff4f1] px-4 py-3 text-sm text-[#8a3d31]">{error}</p>}

      {!isDemo && !loading && (
        <section className="mt-5 grid gap-5 xl:grid-cols-2">
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Recorded kitchen totals</h2>
            <p className="mt-1 text-sm text-[#6b7d73]">Campus data retrieved from the operational APIs</p>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f7f9f6] p-4"><dt className="text-xs text-[#71837a]">Prepared</dt><dd className="mt-2 text-xl font-semibold">{totalPrepared.toFixed(3)} kg</dd></div>
              <div className="rounded-xl bg-[#f7f9f6] p-4"><dt className="text-xs text-[#71837a]">Served</dt><dd className="mt-2 text-xl font-semibold">{totalServed.toFixed(3)} kg</dd></div>
              <div className="rounded-xl bg-[#f7f9f6] p-4"><dt className="text-xs text-[#71837a]">Unserved surplus</dt><dd className="mt-2 text-xl font-semibold">{totalSurplus.toFixed(3)} kg</dd></div>
              <div className="rounded-xl bg-[#f7f9f6] p-4"><dt className="text-xs text-[#71837a]">Plate waste</dt><dd className="mt-2 text-xl font-semibold">{totalPlateWaste.toFixed(3)} kg</dd></div>
            </dl>
          </Card>
          <Card className="flex flex-col justify-between bg-[#173e31] p-6 text-white">
            <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b7f34a]">Data status</p><h2 className="mt-4 text-2xl font-semibold">{production.length + consumption.length + waste.length > 0 ? 'Operational measurements are available' : 'No operational measurements yet'}</h2><p className="mt-3 leading-7 text-[#edf5ef]">{production.length + consumption.length + waste.length > 0 ? 'Totals above reflect only records stored for your assigned campus.' : 'This campus has no production, consumption, or waste records. Add real measurements in Kitchen operations.'}</p></div>
            <Link to="leftovers" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#b7f34a]">Open kitchen operations <ArrowUpRight size={17} /></Link>
          </Card>
        </section>
      )}

      {isDemo && (
      <>
      <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,.65fr)]">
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
                <Tooltip
                  cursor={{ fill: '#f1f5f1' }}
                  wrapperStyle={{ pointerEvents: 'none' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #dce4dc' }}
                  formatter={(value) => [`${Number(value).toLocaleString('en-IN')} meals`, chartMode === 'planned' ? 'Planned' : 'Actual']}
                />
                <Area type="monotone" dataKey={chartMode} name={chartMode === 'planned' ? 'Planned' : 'Actual'} stroke="#4f7d43" strokeWidth={3} fill="url(#demandFill)" activeDot={{ r: 5 }} />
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
                <Tooltip
                  cursor={false}
                  wrapperStyle={{ pointerEvents: 'none' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #dce4dc' }}
                  formatter={(value) => [`${value}%`, 'Illustrative share']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-6 text-xs text-[#65786e]">
            <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#67a860]" />Recovered · 68%</span>
            <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#dce4dc]" />Available · 32%</span>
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
            <p className="mt-3 leading-7 text-[#edf5ef]">Check the illustrative quantities before the kitchen preparation window opens.</p>
          </div>
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#c5d9cd]">Upcoming demo meal · lunch</p>
            <ul className="mt-3 space-y-2">
              {demoMeals.map((meal) => (
                <li key={meal.name} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-[#edf5ef]">{meal.name}</span>
                  <span className="shrink-0 font-medium text-[#b7f34a]">{meal.guide} meals</span>
                </li>
              ))}
            </ul>
          </div>
          <Link to="planning" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#b7f34a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b7f34a]">Open demand planning <ArrowUpRight size={17} /></Link>
        </Card>
      </section>
      </>
      )}
    </div>
  )
}
