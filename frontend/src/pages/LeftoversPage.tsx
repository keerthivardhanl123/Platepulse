import { useState } from 'react'
import { CheckCircle2, ClipboardCheck } from 'lucide-react'
import { demoMeals } from '../data/demo'
import { Badge, Button, Card } from '../components/ui'

export function LeftoversPage() {
  const [reviewed, setReviewed] = useState(false)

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
