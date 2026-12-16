import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { demoDemand, demoMeals } from '../data/demo'
import { Badge, Button, Card } from '../components/ui'
import { useLocation } from 'react-router-dom'
import { operationsApi, type MealIntentionAggregate, type MealSession } from '../services/api'

type DayFilter = 'week' | 'weekdays' | 'weekend'

export function DemandPlanningPage() {
  const location = useLocation()
  const isDemo = location.pathname.startsWith('/demo')
  const [refreshCount, setRefreshCount] = useState(0)
  const [dayFilter, setDayFilter] = useState<DayFilter>('week')
  const [visibleSeries, setVisibleSeries] = useState({ planned: true, actual: true })
  const filteredDemand = demoDemand.filter(({ day }) => {
    if (dayFilter === 'weekdays') return !['Sat', 'Sun'].includes(day)
    if (dayFilter === 'weekend') return ['Sat', 'Sun'].includes(day)
    return true
  })
  const totals = filteredDemand.reduce(
    (sum, point) => ({ planned: sum.planned + point.planned, actual: sum.actual + point.actual }),
    { planned: 0, actual: 0 },
  )
  const plannedGap = totals.planned - totals.actual
  const [loading, setLoading] = useState(!isDemo)
  const [error, setError] = useState('')
  const [sessions, setSessions] = useState<MealSession[]>([])
  const [aggregates, setAggregates] = useState<MealIntentionAggregate[]>([])

  useEffect(() => {
    if (isDemo) {
      return
    }
    let active = true
    async function loadActualPlanning() {
      setLoading(true)
      setError('')
      try {
        const [mealSessions, intentionRows] = await Promise.all([
          operationsApi.meals.list(),
          operationsApi.intentions.list(),
        ])
        if (!active) return
        setSessions(mealSessions)
        setAggregates(intentionRows as MealIntentionAggregate[])
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load planning data.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadActualPlanning()
    return () => { active = false }
  }, [isDemo])

  if (!isDemo) {
    return (
      <div>
        <div><p className="text-sm text-[#71837a]">Planning workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Demand planning</h1><p className="mt-2 text-sm text-[#687c72]">Actual meal sessions and aggregated database intentions.</p></div>
        <div className="mt-5"><Badge>Actual database data</Badge></div>
        {loading ? <div className="mt-5 h-64 animate-pulse rounded-2xl bg-[#e6ece7]" aria-busy="true" /> : (
          <>
            {error && <p role="alert" className="mt-5 rounded-xl border border-[#e9cbc5] bg-[#fff4f1] px-4 py-3 text-sm text-[#8a3d31]">{error}</p>}
            <Card className="mt-5 overflow-hidden">
              <div className="border-b border-[#e1e7e2] p-5 sm:p-6"><h2 className="text-lg font-semibold">Campus intention totals</h2><p className="mt-1 text-sm text-[#6b7d73]">Individual student identities are not included.</p></div>
              {aggregates.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-[#f7f9f6] text-xs uppercase tracking-[0.12em] text-[#61746a]"><tr><th className="px-6 py-4">Meal</th><th className="px-6 py-4">Date</th><th className="px-6 py-4">Yes</th><th className="px-6 py-4">No</th><th className="px-6 py-4">Unsure</th><th className="px-6 py-4">Total</th></tr></thead>
                    <tbody className="divide-y divide-[#e5ebe6]">{aggregates.map((row) => <tr key={row.id}><th className="px-6 py-4 capitalize">{row.meal_type}</th><td className="px-6 py-4">{new Date(row.meal_date).toLocaleDateString('en-IN')}</td><td className="px-6 py-4">{row.yes_count}</td><td className="px-6 py-4">{row.no_count}</td><td className="px-6 py-4">{row.unsure_count}</td><td className="px-6 py-4 font-semibold">{row.total_count}</td></tr>)}</tbody>
                  </table>
                </div>
              ) : <p className="p-6 text-sm text-[#687c72]">No meal sessions or recorded intentions are available for this campus.</p>}
            </Card>
            <Card className="mt-5 p-6 bg-[#173e31] text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b7f34a]">Planning status</p>
              <h2 className="mt-3 text-xl font-semibold">{sessions.length ? `${sessions.length} meal sessions recorded` : 'No meal sessions recorded'}</h2>
              <p className="mt-3 text-sm leading-6 text-[#edf5ef]">Aggregated intentions are optional signals only. They are not a forecast, reservation, or guaranteed meal quantity.</p>
            </Card>
          </>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm text-[#71837a]">Planning workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Demand planning</h1><p className="mt-2 text-sm text-[#687c72]">Illustrative preparation quantities based on demo intentions.</p></div>
        <Button onClick={() => setRefreshCount((value) => value + 1)}><RefreshCw size={17} /> Refresh demo data</Button>
      </div>
      <div className="mt-5"><Badge>Demonstration data only</Badge><span className="ml-3 text-xs text-[#71837a]" aria-live="polite">{refreshCount > 0 ? `Demo refresh ${refreshCount} complete` : 'No live ML predictions'}</span></div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(18rem,.75fr)]">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">Illustrative weekly demand</h2>
            <p className="text-sm text-[#6b7d73]">Demo sample only · daily meal counts, not campus reporting</p>
          </div>
          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by day">
              {([
                ['week', 'Full week'],
                ['weekdays', 'Weekdays'],
                ['weekend', 'Weekend'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={dayFilter === value}
                  onClick={() => setDayFilter(value)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64] ${dayFilter === value ? 'bg-[#173e31] text-white' : 'bg-[#f1f5f1] text-[#52685b] hover:bg-[#e6eee6]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Toggle chart series">
              {([
                ['planned', 'Planned', '#173e31'],
                ['actual', 'Actual', '#78a84e'],
              ] as const).map(([series, label, color]) => (
                <button
                  key={series}
                  type="button"
                  aria-pressed={visibleSeries[series]}
                  onClick={() => setVisibleSeries((current) => ({ ...current, [series]: !current[series] }))}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64] ${visibleSeries[series] ? 'border-[#dce4dc] bg-white text-[#3d5147]' : 'border-transparent bg-[#f1f5f1] text-[#71837a]'}`}
                >
                  <span className="size-2.5 rounded-sm" style={{ backgroundColor: color }} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-6 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredDemand} barGap={4} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dce4dc" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#71837a', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#71837a', fontSize: 12 }} tickFormatter={(value: number) => value.toLocaleString('en-IN')} />
                <Tooltip
                  cursor={{ fill: '#f1f5f1' }}
                  wrapperStyle={{ pointerEvents: 'none' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #dce4dc', boxShadow: '0 8px 24px rgba(23,51,39,0.12)' }}
                  labelStyle={{ color: '#18382e', fontWeight: 600, marginBottom: 4 }}
                  itemStyle={{ color: '#52685b', fontSize: 12 }}
                  formatter={(value, name) => [`${Number(value).toLocaleString('en-IN')} meals`, name === 'planned' ? 'Planned' : 'Actual']}
                />
                {visibleSeries.planned && <Bar dataKey="planned" name="planned" fill="#173e31" radius={[5, 5, 0, 0]} />}
                {visibleSeries.actual && <Bar dataKey="actual" name="actual" fill="#78a84e" radius={[5, 5, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="sr-only" aria-live="polite">
            Showing {filteredDemand.length} {dayFilter === 'weekend' ? 'weekend' : dayFilter === 'weekdays' ? 'weekday' : 'weekly'} entries.
            Planned series {visibleSeries.planned ? 'visible' : 'hidden'}; actual series {visibleSeries.actual ? 'visible' : 'hidden'}.
          </p>
          <div className="mt-4 grid gap-3 border-t border-[#e5ebe6] pt-4 sm:grid-cols-3">
            <div className="rounded-xl bg-[#f7f9f6] p-3">
              <p className="text-xs font-medium text-[#71837a]">Planned total · meals</p>
              <p className="mt-1 text-lg font-semibold text-[#173e31]">{totals.planned.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-xl bg-[#f7f9f6] p-3">
              <p className="text-xs font-medium text-[#71837a]">Actual total · meals</p>
              <p className="mt-1 text-lg font-semibold text-[#173e31]">{totals.actual.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-xl bg-[#f7f9f6] p-3">
              <p className="text-xs font-medium text-[#71837a]">Plan above actual · meals</p>
              <p className="mt-1 text-lg font-semibold text-[#173e31]">{plannedGap.toLocaleString('en-IN')}</p>
            </div>
          </div>
        </Card>
        <Card className="bg-[#173e31] p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b7f34a]">Planning note</p>
          <h2 className="mt-4 text-2xl font-semibold">Preparation quantities are guides, not forecasts.</h2>
          <p className="mt-4 leading-7 text-[#edf5ef]">This demo illustrates how optional intentions and review inputs could support kitchen planning. It does not represent an ML prediction.</p>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="border-b border-[#e1e7e2] p-5 sm:p-6"><h2 className="text-lg font-semibold">Meal preparation guide</h2><p className="mt-1 text-sm text-[#6b7d73]">Demo quantities for the current lunch window · sample data only</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[#f7f9f6] text-xs uppercase tracking-[0.12em] text-[#61746a]"><tr><th scope="col" className="px-6 py-4">Meal</th><th scope="col" className="px-6 py-4">Intentions (meals)</th><th scope="col" className="px-6 py-4">Preparation guide (meals)</th><th scope="col" className="px-6 py-4">Demo leftovers (kg)</th></tr></thead>
            <tbody className="divide-y divide-[#e5ebe6]">{demoMeals.map((meal) => <tr key={meal.name}><th scope="row" className="px-6 py-4 text-left font-semibold">{meal.name}</th><td className="px-6 py-4 text-[#52685b]">{meal.intention.toLocaleString('en-IN')}</td><td className="px-6 py-4 text-[#52685b]">{meal.guide.toLocaleString('en-IN')}</td><td className="px-6 py-4 text-[#52685b]">{meal.leftovers.toLocaleString('en-IN')}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
