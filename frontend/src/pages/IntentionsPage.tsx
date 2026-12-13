import { useState, type FormEvent } from 'react'
import { CheckCircle2, Plus } from 'lucide-react'
import { Badge, Button, Card } from '../components/ui'

export function IntentionsPage() {
  const [meal, setMeal] = useState('Garden bowl')
  const [count, setCount] = useState(486)
  const [saved, setSaved] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCount((value) => value + 1)
    setSaved(true)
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
