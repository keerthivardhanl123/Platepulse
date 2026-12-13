import { useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button, Card } from '../components/ui'

export function SettingsPage() {
  const [notifications, setNotifications] = useState(true)
  const [reducedData, setReducedData] = useState(false)
  const [saved, setSaved] = useState(false)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaved(true)
  }

  return (
    <div>
      <div><p className="text-sm text-[#71837a]">Workspace preferences</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Settings</h1><p className="mt-2 text-sm text-[#687c72]">Configure local demo preferences.</p></div>
      <Card className="mt-5 max-w-2xl p-5 sm:p-6">
        <form onSubmit={save} className="space-y-6">
          <div className="flex items-center justify-between gap-5">
            <div><p className="font-semibold">Planning notifications</p><p className="mt-1 text-sm text-[#6b7d73]">Show demo reminders in the workspace.</p></div>
            <button type="button" role="switch" aria-checked={notifications} onClick={() => setNotifications((value) => !value)} className={`relative h-7 w-12 rounded-full transition-colors ${notifications ? 'bg-[#4f7d43]' : 'bg-[#cbd5ce]'}`}><span className={`absolute top-1 size-5 rounded-full bg-white transition-transform ${notifications ? 'translate-x-6' : 'translate-x-1'}`} /></button>
          </div>
          <div className="flex items-center justify-between gap-5">
            <div><p className="font-semibold">Reduced demo detail</p><p className="mt-1 text-sm text-[#6b7d73]">Hide secondary illustrative metrics.</p></div>
            <button type="button" role="switch" aria-checked={reducedData} onClick={() => setReducedData((value) => !value)} className={`relative h-7 w-12 rounded-full transition-colors ${reducedData ? 'bg-[#4f7d43]' : 'bg-[#cbd5ce]'}`}><span className={`absolute top-1 size-5 rounded-full bg-white transition-transform ${reducedData ? 'translate-x-6' : 'translate-x-1'}`} /></button>
          </div>
          <div className="border-t border-[#e1e7e2] pt-5">
            <Button type="submit">Save preferences</Button>
            {saved && <span className="ml-3 inline-flex items-center gap-2 text-sm font-medium text-[#4f7d43]" aria-live="polite"><CheckCircle2 size={16} /> Saved locally</span>}
          </div>
        </form>
      </Card>
    </div>
  )
}
