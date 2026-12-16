import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Clock3, Plus } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Badge, Button, Card } from '../components/ui'
import {
  ApiError,
  operationsApi,
  type MealIntention,
  type MealIntentionAggregate,
  type MealSession,
} from '../services/api'

export function IntentionsPage() {
  const { user } = useAuth()
  const location = useLocation()
  const isDemo = location.pathname.startsWith('/demo')

  const [meal, setMeal] = useState('Garden bowl')
  const [count, setCount] = useState(486)
  const [saved, setSaved] = useState(false)
  const [sessions, setSessions] = useState<MealSession[]>([])
  const [intentions, setIntentions] = useState<MealIntention[]>([])
  const [aggregates, setAggregates] = useState<MealIntentionAggregate[]>([])
  const [selectedSession, setSelectedSession] = useState<number | null>(null)
  const [choice, setChoice] = useState<'yes' | 'no' | 'unsure'>('yes')
  const [loading, setLoading] = useState(!isDemo)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (isDemo || !user) {
      return
    }

    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [mealSessions, intentionRows] = await Promise.all([
          operationsApi.meals.list(),
          operationsApi.intentions.list(),
        ])
        if (!active) return
        setSessions(mealSessions)
        if (user.role === 'student') {
          const ownRows = intentionRows as MealIntention[]
          setIntentions(ownRows)
          const firstOpenSession = mealSessions.find(
            (session) => new Date(session.check_in_cutoff).getTime() > Date.now(),
          )
          setSelectedSession(firstOpenSession?.id ?? mealSessions[0]?.id ?? null)
          const existing = ownRows.find((row) => row.meal_session === firstOpenSession?.id)
          if (existing) setChoice(existing.intention)
        } else {
          setAggregates(intentionRows as MealIntentionAggregate[])
        }
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load meal intentions.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [isDemo, user])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCount((value) => value + 1)
    setSaved(true)
  }

  async function submitDatabaseIntention(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedSession) return
    setPending(true)
    setError('')
    setSuccess('')
    try {
      const existing = intentions.find((row) => row.meal_session === selectedSession)
      const updated = existing
        ? await operationsApi.intentions.update(existing.id, choice)
        : await operationsApi.intentions.create({ meal_session: selectedSession, intention: choice })
      setIntentions((current) => existing
        ? current.map((row) => row.id === updated.id ? updated : row)
        : [...current, updated])
      setSuccess(existing ? 'Your meal intention was updated.' : 'Your meal intention was saved.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not save your meal intention.')
    } finally {
      setPending(false)
    }
  }

  if (isDemo) {
    return (
      <div>
        <div><p className="text-sm text-[#71837a]">Optional student input</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Meal intentions</h1><p className="mt-2 text-sm text-[#687c72]">Optional indications for {user.campus.name}. No ordering or reservation.</p></div>
        <div className="mt-5"><Badge>Database record</Badge></div>

        {error && <p role="alert" className="mt-5 rounded-xl border border-[#e9cbc5] bg-[#fff4f1] px-4 py-3 text-sm text-[#8a3d31]">{error}</p>}
        {success && <p role="status" className="mt-5 rounded-xl border border-[#cfe0c8] bg-[#f0f7eb] px-4 py-3 text-sm text-[#335d3f]">{success}</p>}

        {user.role === 'student' ? (
          <section className="mt-5 grid gap-5 xl:grid-cols-[.7fr_1.3fr]">
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Your meal intention</h2>
              <p className="mt-1 text-sm text-[#6b7d73]">Changes are allowed until the published check-in cutoff.</p>
              {sessions.length ? (
                <form onSubmit={submitDatabaseIntention} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="meal-session" className="text-sm font-semibold">Meal session</label>
                    <select
                      id="meal-session"
                      value={selectedSession ?? ''}
                      onChange={(event) => {
                        const id = Number(event.target.value)
                        setSelectedSession(id)
                        setChoice(intentions.find((row) => row.meal_session === id)?.intention ?? 'yes')
                        setSuccess('')
                      }}
                      className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm outline-none focus:border-[#7aa283]"
                    >
                      {sessions.map((session) => (
                        <option key={session.id} value={session.id}>
                          {session.meal_type[0].toUpperCase() + session.meal_type.slice(1)} · {new Date(`${session.meal_date}T00:00:00`).toLocaleDateString('en-IN')}
                        </option>
                      ))}
                    </select>
                  </div>
                  <fieldset>
                    <legend className="text-sm font-semibold">Optional intention</legend>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(['yes', 'no', 'unsure'] as const).map((value) => (
                        <button key={value} type="button" aria-pressed={choice === value} onClick={() => setChoice(value)} className={`min-h-11 rounded-xl border text-sm font-semibold capitalize ${choice === value ? 'border-[#173e31] bg-[#173e31] text-white' : 'border-[#dce4dc] bg-white text-[#52685b]'}`}>
                          {value}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  {selectedSession && (() => {
                    const session = sessions.find((row) => row.id === selectedSession)
                    if (!session) return null
                    return <p className="flex items-center gap-2 text-xs text-[#71837a]"><Clock3 size={14} /> Cutoff: {new Date(session.check_in_cutoff).toLocaleString('en-IN')}</p>
                  })()}
                  <Button type="submit" disabled={pending || !selectedSession} className="w-full">
                    {pending ? 'Saving…' : intentions.find((row) => row.meal_session === selectedSession) ? 'Update intention' : 'Save intention'}
                  </Button>
                </form>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-[#cbd8ce] p-5 text-sm text-[#687c72]">No meal sessions are available for your campus yet.</div>
              )}
            </Card>
            <Card className="p-5 sm:p-6">
              <p className="text-sm text-[#6a7d72]">Your recorded intentions</p>
              {intentions.length ? (
                <div className="mt-4 divide-y divide-[#e5ebe6]">
                  {intentions.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-4 py-4 first:pt-0">
                      <div><p className="font-semibold capitalize">{row.meal_type}</p><p className="mt-1 text-xs text-[#71837a]">{new Date(row.meal_date).toLocaleDateString('en-IN')} · Recorded database value</p></div>
                      <span className="rounded-full bg-[#eef7e8] px-3 py-1 text-xs font-semibold capitalize text-[#32604a]">{row.intention}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-5 text-sm leading-6 text-[#687c72]">You have not submitted a meal intention yet.</p>
              )}
            </Card>
          </section>
        ) : (
          <Card className="mt-5 overflow-hidden">
            <div className="border-b border-[#e1e7e2] p-5 sm:p-6"><h2 className="text-lg font-semibold">Campus intention summary</h2><p className="mt-1 text-sm text-[#6b7d73]">Aggregated database counts · individual student records are not shown</p></div>
            {aggregates.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-[#f7f9f6] text-xs uppercase tracking-[0.12em] text-[#61746a]"><tr><th className="px-6 py-4">Meal</th><th className="px-6 py-4">Date</th><th className="px-6 py-4">Yes</th><th className="px-6 py-4">No</th><th className="px-6 py-4">Unsure</th><th className="px-6 py-4">Total</th></tr></thead>
                  <tbody className="divide-y divide-[#e5ebe6]">
                    {aggregates.map((row) => (
                      <tr key={row.id}><th className="px-6 py-4 capitalize">{row.meal_type}</th><td className="px-6 py-4">{new Date(row.meal_date).toLocaleDateString('en-IN')}</td><td className="px-6 py-4">{row.yes_count}</td><td className="px-6 py-4">{row.no_count}</td><td className="px-6 py-4">{row.unsure_count}</td><td className="px-6 py-4 font-semibold">{row.total_count}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="p-6 text-sm text-[#687c72]">No meal sessions or intention aggregates are recorded for this campus.</p>}
          </Card>
        )}
      </div>
    )
  }

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading meal intentions">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-[#dde7df]" />
        <div className="mt-6 grid gap-5 xl:grid-cols-[.7fr_1.3fr]">
          <div className="h-72 animate-pulse rounded-2xl bg-[#e6ece7]" />
          <div className="h-72 animate-pulse rounded-2xl bg-[#e6ece7]" />
        </div>
      </div>
    )
  }

  if (!user?.campus) {
    return (
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Meal intentions</h1>
        <Card className="mt-5 p-6"><h2 className="font-semibold">Campus assignment required</h2><p className="mt-2 text-sm leading-6 text-[#687c72]">Your account is not assigned to a campus yet. An administrator must assign one before meal intentions or campus records can be used.</p></Card>
      </div>
    )
  }

  return (
    <div>
      <div><p className="text-sm text-[#71837a]">Optional student input</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Meal intentions</h1><p className="mt-2 text-sm text-[#687c72]">Optional indications only. No ordering, payment, or reservation.</p></div>
      <div className="mt-5"><Badge>Demonstration workspace</Badge></div>

      <section className="mt-5 grid gap-5 xl:grid-cols-[.7fr_1.3fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Add a demo intention</h2>
          <p className="mt-1 text-sm text-[#6b7d73]">This updates local demonstration state only.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div><label htmlFor="meal" className="text-sm font-semibold">Meal</label><select id="meal" value={meal} onChange={(event) => setMeal(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm outline-none focus:border-[#7aa283]"><option>Garden bowl</option><option>Herb rice & lentils</option><option>Roasted vegetable pasta</option></select></div>
            <Button type="submit" className="w-full"><Plus size={17} /> Add intention</Button>
            {saved && <p className="flex items-center gap-2 text-sm font-medium text-[#4f7d43]" aria-live="polite"><CheckCircle2 size={16} /> Demo intention added for {meal}</p>}
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <p className="text-sm text-[#6a7d72]">Current demo intention count</p>
          <p className="mt-3 text-5xl font-semibold tracking-tight">{count}</p>
          <p className="mt-3 text-sm leading-6 text-[#65786e]">The count changes only in this browser session. It is not sent to a server or used to create a real forecast.</p>
          <div className="mt-6 rounded-2xl bg-[#eef7e8] p-5">
            <p className="text-sm font-semibold text-[#32604a]">Student-friendly principle</p>
            <p className="mt-2 text-sm leading-6 text-[#4f6458]">Indicating an intention is optional and does not reserve, pay for, or guarantee a meal.</p>
          </div>
        </Card>
      </section>
    </div>
  )
}
