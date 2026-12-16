import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, ClipboardCheck } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { demoMeals } from '../data/demo'
import { Badge, Button, Card } from '../components/ui'
import {
  ApiError,
  operationsApi,
  type ConsumptionRecord,
  type MealSession,
  type MenuItem,
  type ProductionRecord,
  type WasteRecord,
} from '../services/api'

export function LeftoversPage() {
  const { user } = useAuth()
  const location = useLocation()
  const isDemo = location.pathname.startsWith('/demo')
  const [reviewed, setReviewed] = useState(false)

  const [loading, setLoading] = useState(!isDemo)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [sessions, setSessions] = useState<MealSession[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [production, setProduction] = useState<ProductionRecord[]>([])
  const [consumption, setConsumption] = useState<ConsumptionRecord[]>([])
  const [waste, setWaste] = useState<WasteRecord[]>([])
  const [sessionId, setSessionId] = useState('')
  const [menuItemId, setMenuItemId] = useState('')
  const [preparedKg, setPreparedKg] = useState('')
  const [servedKg, setServedKg] = useState('')
  const [surplusKg, setSurplusKg] = useState('')
  const [plateWasteKg, setPlateWasteKg] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (isDemo || !user) {
      return
    }
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [mealSessions, items, prepared, served, wasteRows] = await Promise.all([
          operationsApi.meals.list(),
          operationsApi.menuItems.list(),
          operationsApi.production.list(),
          operationsApi.consumption.list(),
          operationsApi.waste.list(),
        ])
        if (!active) return
        setSessions(mealSessions)
        setMenuItems(items)
        setProduction(prepared)
        setConsumption(served)
        setWaste(wasteRows)
        setSessionId(String(mealSessions[0]?.id ?? ''))
        setMenuItemId(String(items[0]?.id ?? ''))
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load kitchen operations.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [isDemo, user])

  async function submitRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sessionId || !menuItemId) {
      setError('Select a meal session and dish.')
      return
    }
    setPending(true)
    setError('')
    setSuccess('')
    try {
      const mealSession = Number(sessionId)
      const menuItem = Number(menuItemId)
      if (preparedKg) {
        const existing = production.find((row) => row.meal_session === mealSession && row.menu_item === menuItem)
        const record = existing
          ? await operationsApi.production.update(existing.id, { food_prepared_kg: preparedKg })
          : await operationsApi.production.create({ meal_session: mealSession, menu_item: menuItem, food_prepared_kg: preparedKg })
        setProduction((rows) => existing ? rows.map((row) => row.id === record.id ? record : row) : [...rows, record])
      }
      if (servedKg) {
        const existing = consumption.find((row) => row.meal_session === mealSession && row.menu_item === menuItem)
        const record = existing
          ? await operationsApi.consumption.update(existing.id, { food_served_kg: servedKg })
          : await operationsApi.consumption.create({ meal_session: mealSession, menu_item: menuItem, food_served_kg: servedKg })
        setConsumption((rows) => existing ? rows.map((row) => row.id === record.id ? record : row) : [...rows, record])
      }
      if (surplusKg || plateWasteKg) {
        if (!surplusKg || !plateWasteKg) throw new ApiError('Enter both unserved surplus and plate waste in kg.')
        const existing = waste.find((row) => row.meal_session === mealSession && row.menu_item === menuItem)
        const payload = { unserved_surplus_kg: surplusKg, plate_waste_kg: plateWasteKg }
        const record = existing
          ? await operationsApi.waste.update(existing.id, payload)
          : await operationsApi.waste.create({ meal_session: mealSession, menu_item: menuItem, ...payload })
        setWaste((rows) => existing ? rows.map((row) => row.id === record.id ? record : row) : [...rows, record])
      }
      setSuccess('Kitchen measurement saved.')
      setPreparedKg('')
      setServedKg('')
      setSurplusKg('')
      setPlateWasteKg('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save the kitchen measurement.')
    } finally {
      setPending(false)
    }
  }

  if (isDemo) {
    return (
      <div>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-sm text-[#71837a]">Recovery workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Leftovers & recovery</h1><p className="mt-2 text-sm text-[#687c72]">Review remaining food and document safe recovery steps.</p></div>
          <Button onClick={() => setReviewed(true)}><ClipboardCheck size={17} /> Review recovery</Button>
        </div>
        <div className="mt-5"><Badge>Demonstration data</Badge>{reviewed && <span className="ml-3 inline-flex items-center gap-2 text-xs font-semibold text-[#4f7d43]" aria-live="polite"><CheckCircle2 size={15} /> Demo review completed</span>}</div>
        <section className="mt-5 grid gap-5 md:grid-cols-3">
          {[['38 kg', 'Remaining'], ['26 kg', 'Recovered'], ['68%', 'Recovery rate']].map(([value, label]) => (
            <Card key={label} className="p-5"><p className="text-sm text-[#6a7d72]">{label}</p><p className="mt-3 text-3xl font-semibold">{value}</p></Card>
          ))}
        </section>
        <Card className="mt-5 overflow-hidden">
          <div className="border-b border-[#e1e7e2] p-5 sm:p-6"><h2 className="text-lg font-semibold">Recovery queue</h2><p className="mt-1 text-sm text-[#6b7d73]">Illustrative items requiring a documented review</p></div>
          <div className="divide-y divide-[#e5ebe6]">
            {demoMeals.map((meal) => (
              <div key={meal.name} className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div><p className="font-semibold">{meal.name}</p><p className="mt-1 text-sm text-[#6b7d73]">{meal.leftovers} kg remaining · Temperature review required</p></div>
                <span className="w-fit rounded-full bg-[#fff5d9] px-3 py-1 text-xs font-semibold text-[#8a6418]">{reviewed ? 'Review documented' : 'Awaiting review'}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    )
  }

  if (loading) {
    return <div aria-busy="true"><div className="h-8 w-64 animate-pulse rounded-lg bg-[#dde7df]" /><div className="mt-6 h-80 animate-pulse rounded-2xl bg-[#e6ece7]" /></div>
  }
  if (!user?.campus) {
    return <div><h1 className="text-3xl font-semibold tracking-tight">Kitchen operations</h1><Card className="mt-5 p-6"><h2 className="font-semibold">Campus assignment required</h2><p className="mt-2 text-sm text-[#687c72]">Assign this account to a campus before viewing or recording kitchen measurements.</p></Card></div>
  }
  if (user.role === 'student') {
    return <div><h1 className="text-3xl font-semibold tracking-tight">Kitchen operations</h1><Card className="mt-5 p-6"><h2 className="font-semibold">Kitchen staff access required</h2><p className="mt-2 text-sm text-[#687c72]">Student accounts cannot view or change operational measurements.</p></Card></div>
  }

  const totalPrepared = production.reduce((sum, row) => sum + Number(row.food_prepared_kg), 0)
  const totalServed = consumption.reduce((sum, row) => sum + Number(row.food_served_kg), 0)
  const totalSurplus = waste.reduce((sum, row) => sum + Number(row.unserved_surplus_kg), 0)
  const totalPlateWaste = waste.reduce((sum, row) => sum + Number(row.plate_waste_kg), 0)

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm text-[#71837a]">Recovery workspace · {user.campus.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Kitchen operations</h1><p className="mt-2 text-sm text-[#687c72]">Production, consumption, and measured waste records.</p></div>
        <Badge>Actual database measurements</Badge>
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl border border-[#e9cbc5] bg-[#fff4f1] px-4 py-3 text-sm text-[#8a3d31]">{error}</p>}
      {success && <p role="status" className="mt-5 rounded-xl border border-[#cfe0c8] bg-[#f0f7eb] px-4 py-3 text-sm text-[#335d3f]">{success}</p>}

      <section className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [`${totalPrepared.toFixed(3)} kg`, 'Prepared'],
          [`${totalServed.toFixed(3)} kg`, 'Served'],
          [`${totalSurplus.toFixed(3)} kg`, 'Unserved surplus'],
          [`${totalPlateWaste.toFixed(3)} kg`, 'Plate waste'],
        ].map(([value, label]) => <Card key={label} className="p-5"><p className="text-sm text-[#6a7d72]">{label}</p><p className="mt-3 text-2xl font-semibold">{value}</p></Card>)}
      </section>

      <Card className="mt-5 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Create or update measurements</h2>
        <p className="mt-1 text-sm text-[#6b7d73]">Leave a stage blank to keep its existing record unchanged.</p>
        <form onSubmit={submitRecord} className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div><label className="text-sm font-semibold" htmlFor="kitchen-session">Meal session</label><select id="kitchen-session" value={sessionId} onChange={(event) => setSessionId(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm"><option value="">Select session</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.meal_type} · {session.meal_date}</option>)}</select></div>
          <div><label className="text-sm font-semibold" htmlFor="kitchen-dish">Dish</label><select id="kitchen-dish" value={menuItemId} onChange={(event) => setMenuItemId(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm"><option value="">Select dish</option>{menuItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          <div><label className="text-sm font-semibold" htmlFor="prepared">Prepared (kg)</label><input id="prepared" type="number" min="0" step="0.001" value={preparedKg} onChange={(event) => setPreparedKg(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] px-3 text-sm" /></div>
          <div><label className="text-sm font-semibold" htmlFor="served">Served (kg)</label><input id="served" type="number" min="0" step="0.001" value={servedKg} onChange={(event) => setServedKg(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] px-3 text-sm" /></div>
          <div><label className="text-sm font-semibold" htmlFor="surplus">Unserved surplus (kg)</label><input id="surplus" type="number" min="0" step="0.001" value={surplusKg} onChange={(event) => setSurplusKg(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] px-3 text-sm" /></div>
          <div><label className="text-sm font-semibold" htmlFor="plate-waste">Plate waste (kg)</label><input id="plate-waste" type="number" min="0" step="0.001" value={plateWasteKg} onChange={(event) => setPlateWasteKg(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] px-3 text-sm" /></div>
          <div className="md:col-span-2 xl:col-span-3"><Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save measurements'}</Button></div>
        </form>
      </Card>

      <Card className="mt-5 overflow-hidden">
        <div className="border-b border-[#e1e7e2] p-5 sm:p-6"><h2 className="text-lg font-semibold">Recorded measurements</h2><p className="mt-1 text-sm text-[#6b7d73]">Dish IDs are shown until a kitchen menu display name is added.</p></div>
        {production.length || consumption.length || waste.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-[#f7f9f6] text-xs uppercase tracking-[0.12em] text-[#61746a]"><tr><th className="px-6 py-4">Session</th><th className="px-6 py-4">Dish</th><th className="px-6 py-4">Prepared kg</th><th className="px-6 py-4">Served kg</th><th className="px-6 py-4">Surplus kg</th><th className="px-6 py-4">Plate waste kg</th></tr></thead>
              <tbody className="divide-y divide-[#e5ebe6]">
                {menuItems.map((item) => {
                  const prepared = production.find((row) => row.menu_item === item.id)
                  const served = consumption.find((row) => row.menu_item === item.id)
                  const wasteRow = waste.find((row) => row.menu_item === item.id)
                  if (!prepared && !served && !wasteRow) return null
                  return <tr key={item.id}><td className="px-6 py-4">{sessions.find((session) => session.id === (prepared?.meal_session ?? served?.meal_session ?? wasteRow?.meal_session))?.meal_type ?? '—'}</td><th className="px-6 py-4">{item.name}</th><td className="px-6 py-4">{prepared?.food_prepared_kg ?? '—'}</td><td className="px-6 py-4">{served?.food_served_kg ?? '—'}</td><td className="px-6 py-4">{wasteRow?.unserved_surplus_kg ?? '—'}</td><td className="px-6 py-4">{wasteRow?.plate_waste_kg ?? '—'}</td></tr>
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-6 text-sm text-[#687c72]">No kitchen measurements have been recorded for this campus.</p>}
      </Card>
    </div>
  )
}
