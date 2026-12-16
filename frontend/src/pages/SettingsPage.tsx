import { useState, type FormEvent } from 'react'
import { CheckCircle2, KeyRound, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Button, Card } from '../components/ui'
import { ApiError, authPost } from '../services/api'

export function SettingsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState(true)
  const [reducedData, setReducedData] = useState(false)
  const [saved, setSaved] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState<unknown>(null)
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordPending, setPasswordPending] = useState(false)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaved(true)
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordError(null)
    setPasswordMessage('')
    if (newPassword !== confirmPassword) {
      setPasswordError(new Error('Your new passwords do not match.'))
      return
    }

    setPasswordPending(true)
    try {
      const response = await authPost<{ message: string }>('/api/auth/password-change/', {
        currentPassword,
        newPassword,
      })
      setPasswordMessage(response.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (error) {
      setPasswordError(error)
    } finally {
      setPasswordPending(false)
    }
  }

  return (
    <div>
      <div><p className="text-sm text-[#71837a]">Workspace preferences</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Settings</h1><p className="mt-2 text-sm text-[#687c72]">Configure local demo preferences.</p></div>
      {user && (
        <section className="mt-6 grid max-w-4xl gap-5 lg:grid-cols-2" aria-label="Account settings">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eef7e8] text-[#4f7d43]"><UserRound size={20} /></span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Your account</h2>
                <p className="mt-1 text-sm text-[#6b7d73]">Signed in with a secure server-managed session.</p>
              </div>
            </div>
            <dl className="mt-5 space-y-3 border-t border-[#e5ebe6] pt-4 text-sm">
              <div><dt className="text-xs font-medium text-[#71837a]">Name</dt><dd className="mt-1 font-semibold text-[#29483a]">{user.name}</dd></div>
              <div><dt className="text-xs font-medium text-[#71837a]">Email</dt><dd className="mt-1 break-all font-semibold text-[#29483a]">{user.email}</dd></div>
            </dl>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eef7e8] text-[#4f7d43]"><KeyRound size={20} /></span>
              <div>
                <h2 className="text-lg font-semibold">Change password</h2>
                <p className="mt-1 text-sm text-[#6b7d73]">Confirm your current password to set a new one.</p>
              </div>
            </div>
            <form onSubmit={changePassword} className="mt-5 space-y-3">
              <div>
                <label htmlFor="current-password" className="text-sm font-semibold">Current password</label>
                <input id="current-password" name="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} aria-invalid={passwordError instanceof ApiError && Boolean(passwordError.errors?.currentPassword?.length)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm outline-none focus:border-[#7aa283] focus:ring-4 focus:ring-[#dcebd8]" />
                {passwordError instanceof ApiError && passwordError.errors?.currentPassword && <p className="mt-1 text-xs text-[#9c4438]">{passwordError.errors.currentPassword.join(' ')}</p>}
              </div>
              <div>
                <label htmlFor="new-password" className="text-sm font-semibold">New password</label>
                <input id="new-password" name="new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} aria-invalid={passwordError instanceof ApiError && Boolean(passwordError.errors?.newPassword?.length)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm outline-none focus:border-[#7aa283] focus:ring-4 focus:ring-[#dcebd8]" />
                {passwordError instanceof ApiError && passwordError.errors?.newPassword && <p className="mt-1 text-xs text-[#9c4438]">{passwordError.errors.newPassword.join(' ')}</p>}
              </div>
              <div>
                <label htmlFor="confirm-new-password" className="text-sm font-semibold">Confirm new password</label>
                <input id="confirm-new-password" name="confirm-new-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#ced8d1] bg-white px-3 text-sm outline-none focus:border-[#7aa283] focus:ring-4 focus:ring-[#dcebd8]" />
              </div>
              {passwordError instanceof Error && !(passwordError instanceof ApiError) && <p role="alert" className="text-sm text-[#9c4438]">{passwordError.message}</p>}
              {passwordError instanceof ApiError && <p role="alert" className="text-sm text-[#9c4438]">{passwordError.message}</p>}
              {passwordMessage && <p role="status" className="text-sm font-medium text-[#4f7d43]">{passwordMessage}</p>}
              <Button type="submit" disabled={passwordPending}>{passwordPending ? 'Updating…' : 'Update password'}</Button>
              <p className="text-xs text-[#71837a]">Forgot your current password? <Link to="/forgot-password" className="font-semibold text-[#477344] hover:text-[#173e31]">Reset it by email</Link></p>
            </form>
          </Card>
        </section>
      )}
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
