import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Mail, UserRound } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AuthLayout } from '../components/AuthLayout'
import { useAuth } from '../auth/useAuth'
import { ApiError, authPost } from '../services/api'

const inputClass = 'mt-2 h-12 w-full rounded-xl border border-[#d6ded7] bg-white px-4 text-sm text-[#173e31] shadow-sm outline-none transition focus:border-[#638c6b] focus:ring-4 focus:ring-[#dcebd8] placeholder:text-[#89968e]'

function PageTitle({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: ReactNode }) {
  return (
    <div className="mb-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#58834b]">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-[#153a2d] sm:text-[2.1rem]">{title}</h2>
      <p className="mt-3 text-sm leading-6 text-[#62756b]">{description}</p>
      {children}
    </div>
  )
}

function FormAlert({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl border border-[#e9cbc5] bg-[#fff4f1] px-4 py-3 text-sm text-[#8a3d31]">{children}</p>
}

function ApiFieldError({ error, field }: { error: unknown; field: string }) {
  if (!(error instanceof ApiError)) return null
  const messages = error.errors?.[field]
  if (!messages?.length) return null
  return <p id={`${field}-error`} className="mt-2 text-xs leading-5 text-[#9c4438]">{messages.join(' ')}</p>
}

function PasswordInput({
  value,
  onChange,
  id = 'password',
  label = 'Password',
  autoComplete = 'current-password',
  error,
}: {
  value: string
  onChange: (value: string) => void
  id?: string
  label?: string
  autoComplete?: string
  error?: unknown
}) {
  const [visible, setVisible] = useState(false)
  const hasError = error instanceof ApiError && Boolean(error.errors?.password?.length)

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-[#29483a]">{label}</label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          minLength={8}
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={hasError}
          aria-describedby={hasError ? 'password-error' : undefined}
          className={`${inputClass} pr-12`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-[#63776b] hover:bg-[#f1f5f1]"
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      <ApiFieldError error={error} field="password" />
    </div>
  )
}

function SubmitButton({ children, pending }: { children: ReactNode; pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#173e31] px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(23,62,49,.16)] transition hover:bg-[#245743] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f8a64] disabled:cursor-wait disabled:opacity-70"
    >
      {pending ? 'Please wait…' : children}
      {!pending && <ArrowRight size={17} aria-hidden="true" />}
    </button>
  )
}

function NetworkNotice() {
  const { serviceError } = useAuth()
  return serviceError ? <FormAlert>{serviceError} Start the Django API to use account features.</FormAlert> : null
}

export function LoginPage() {
  const { login, serviceError } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const resetMessage = (location.state as { message?: string } | null)?.message
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      await login(email, password, rememberMe)
      const state = location.state as { from?: { pathname?: string; search?: string } } | null
      const target = state?.from?.pathname?.startsWith('/app')
        ? `${state.from.pathname}${state.from.search ?? ''}`
        : '/app'
      navigate(target, { replace: true })
    } catch (requestError) {
      setError(requestError)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <PageTitle eyebrow="Welcome back" title="Sign in to your workspace" description="Pick up where your dining team left off." />
      {resetMessage && <p role="status" className="mb-4 rounded-xl border border-[#cfe0c8] bg-[#f0f7eb] px-4 py-3 text-sm text-[#335d3f]">{resetMessage}</p>}
      <div className="space-y-4">
        {serviceError && <NetworkNotice />}
        {error instanceof Error && <FormAlert>{error.message}</FormAlert>}
      </div>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <div>
          <label htmlFor="email" className="text-sm font-semibold text-[#29483a]">Work email</label>
          <div className="relative">
            <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#84948a]" aria-hidden="true" />
            <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={error instanceof ApiError && Boolean(error.errors?.email?.length)} aria-describedby={error instanceof ApiError && error.errors?.email?.length ? 'email-error' : undefined} className={`${inputClass} pl-11`} placeholder="you@campus.edu" />
          </div>
          <ApiFieldError error={error} field="email" />
        </div>
        <PasswordInput value={password} onChange={setPassword} error={error} />
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="inline-flex min-h-9 items-center gap-2 text-[#52685b]">
            <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} className="size-4 accent-[#173e31]" />
            Keep me signed in
          </label>
          <Link to="/forgot-password" className="font-semibold text-[#477344] hover:text-[#173e31]">Forgot password?</Link>
        </div>
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
      <p className="mt-7 text-center text-sm text-[#687b70]">
        New to PlatePulse? <Link to="/register" className="font-semibold text-[#477344] hover:text-[#173e31]">Create an account</Link>
      </p>
      <Link to="/demo" className="mt-7 flex items-center justify-center gap-2 text-xs font-medium text-[#74847a] hover:text-[#173e31]">
        <ArrowLeft size={14} /> Continue to the public demo
      </Link>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const { register, serviceError } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (password !== confirmPassword) {
      setError(new Error('Your passwords do not match.'))
      return
    }

    setPending(true)
    try {
      await register(name, email, password)
      navigate('/app', { replace: true })
    } catch (requestError) {
      setError(requestError)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <PageTitle eyebrow="Start with a clear view" title="Create your account" description="Set up your PlatePulse workspace with your campus email." />
      <div className="space-y-4">
        {serviceError && <NetworkNotice />}
        {error instanceof Error && <FormAlert>{error.message}</FormAlert>}
      </div>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="name" className="text-sm font-semibold text-[#29483a]">Your name</label>
          <div className="relative">
            <UserRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#84948a]" aria-hidden="true" />
            <input id="name" name="name" type="text" autoComplete="name" maxLength={150} required value={name} onChange={(event) => setName(event.target.value)} aria-invalid={error instanceof ApiError && Boolean(error.errors?.name?.length)} className={`${inputClass} pl-11`} placeholder="Alex Morgan" />
          </div>
          <ApiFieldError error={error} field="name" />
        </div>
        <div>
          <label htmlFor="email" className="text-sm font-semibold text-[#29483a]">Campus email</label>
          <div className="relative">
            <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#84948a]" aria-hidden="true" />
            <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={error instanceof ApiError && Boolean(error.errors?.email?.length)} aria-describedby={error instanceof ApiError && error.errors?.email?.length ? 'email-error' : undefined} className={`${inputClass} pl-11`} placeholder="you@campus.edu" />
          </div>
          <ApiFieldError error={error} field="email" />
        </div>
        <PasswordInput value={password} onChange={setPassword} label="Create password" autoComplete="new-password" error={error} />
        <p className="-mt-2 text-xs text-[#77877d]">Use at least 8 characters. Avoid common or easily guessed passwords.</p>
        <div>
          <label htmlFor="confirm-password" className="text-sm font-semibold text-[#29483a]">Confirm password</label>
          <input id="confirm-password" name="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass} />
        </div>
        <SubmitButton pending={pending}>Create account</SubmitButton>
      </form>
      <p className="mt-7 text-center text-sm text-[#687b70]">
        Already have an account? <Link to="/login" className="font-semibold text-[#477344] hover:text-[#173e31]">Sign in</Link>
      </p>
      <p className="mt-3 text-center text-sm text-[#687b70]">
        Representing an NGO? <Link to="/ngo/register" className="font-semibold text-[#477344] hover:text-[#173e31]">Register as a partner</Link>
      </p>
      <p className="mt-5 text-center text-xs leading-5 text-[#7a897f]">Self-registration creates a standard account; campus privileges are not assigned automatically.</p>
    </AuthLayout>
  )
}

export function NgoRegisterPage() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [serviceCities, setServiceCities] = useState('')
  const [serviceLocations, setServiceLocations] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (password !== confirmPassword) {
      setError(new Error('Your passwords do not match.'))
      return
    }
    setPending(true)
    try {
      await authPost<{ message: string }>('/api/auth/ngo/register/', {
        name,
        email,
        password,
        organizationName,
        registrationNumber,
        contactName,
        contactEmail,
        contactPhone,
        serviceCities,
        serviceLocations,
      })
      navigate('/login', {
        replace: true,
        state: { message: 'NGO registration submitted. An administrator must verify and activate the account.' },
      })
    } catch (requestError) {
      setError(requestError)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <PageTitle eyebrow="NGO partner access" title="Register a recovery partner" description="Submit organization details for campus administrator verification." />
      {error instanceof Error && <FormAlert>{error.message}</FormAlert>}
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <input aria-label="Account holder name" className={inputClass} required value={name} onChange={(event) => setName(event.target.value)} placeholder="Account holder name" />
        <input aria-label="Account email" type="email" className={inputClass} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Account email" />
        <input aria-label="Organization name" className={inputClass} required value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="Organization name" />
        <input aria-label="Registration number" className={inputClass} value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} placeholder="Registration number (optional)" />
        <input aria-label="Contact name" className={inputClass} required value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Contact name" />
        <input aria-label="Contact email" type="email" className={inputClass} required value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} placeholder="Contact email" />
        <input aria-label="Contact phone" className={inputClass} required value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} placeholder="Contact phone" />
        <input aria-label="Service cities" className={inputClass} required value={serviceCities} onChange={(event) => setServiceCities(event.target.value)} placeholder="Service cities" />
        <input aria-label="Password" type="password" minLength={8} className={`${inputClass} sm:col-span-1`} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Create password" />
        <input aria-label="Confirm password" type="password" minLength={8} className={`${inputClass} sm:col-span-1`} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Confirm password" />
        <textarea aria-label="Service locations" className="min-h-24 rounded-xl border border-[#d6ded7] bg-white px-4 py-3 text-sm sm:col-span-2" required value={serviceLocations} onChange={(event) => setServiceLocations(event.target.value)} placeholder="Collection areas and service locations" />
        <div className="sm:col-span-2"><SubmitButton pending={pending}>Submit NGO registration</SubmitButton></div>
      </form>
      <p className="mt-6 text-center text-sm text-[#687b70]">Already registered? <Link to="/login" className="font-semibold text-[#477344]">Sign in</Link></p>
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      const response = await authPost<{ message: string }>('/api/auth/password-reset/', { email })
      setMessage(response.message)
    } catch (requestError) {
      setError(requestError)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <PageTitle eyebrow="Account recovery" title="Reset your password" description="We’ll send a secure reset link if an account matches that email." />
      <div className="space-y-4">
        <NetworkNotice />
        {error instanceof Error && <FormAlert>{error.message}</FormAlert>}
        {message && <p role="status" className="rounded-xl border border-[#cfe0c8] bg-[#f0f7eb] px-4 py-3 text-sm leading-6 text-[#335d3f]">{message}</p>}
      </div>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <div>
          <label htmlFor="email" className="text-sm font-semibold text-[#29482a]">Account email</label>
          <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => { setEmail(event.target.value); setMessage('') }} aria-invalid={error instanceof ApiError && Boolean(error.errors?.email?.length)} className={inputClass} placeholder="you@campus.edu" />
          <ApiFieldError error={error} field="email" />
        </div>
        <SubmitButton pending={pending}>Send reset link</SubmitButton>
      </form>
      <Link to="/login" className="mt-7 flex items-center justify-center gap-2 text-sm font-semibold text-[#477344] hover:text-[#173e31]">
        <ArrowLeft size={15} /> Back to sign in
      </Link>
    </AuthLayout>
  )
}

export function ResetPasswordPage() {
  const { uid = '', token = '' } = useParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (password !== confirmPassword) {
      setError(new Error('Your passwords do not match.'))
      return
    }

    setPending(true)
    try {
      await authPost('/api/auth/password-reset/confirm/', { uid, token, password })
      navigate('/login', { replace: true, state: { message: 'Your password has been updated. Sign in with your new password.' } })
    } catch (requestError) {
      setError(requestError)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <PageTitle eyebrow="Secure your account" title="Choose a new password" description="Use a unique password that is hard to guess." />
      <div className="space-y-4">{error instanceof Error && <FormAlert>{error.message}</FormAlert>}</div>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <PasswordInput value={password} onChange={setPassword} label="New password" autoComplete="new-password" error={error} />
        <div>
          <label htmlFor="confirm-password" className="text-sm font-semibold text-[#29483a]">Confirm new password</label>
          <input id="confirm-password" name="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass} />
        </div>
        <SubmitButton pending={pending}>Update password</SubmitButton>
      </form>
      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-[#7a897f]">
        <KeyRound size={14} /> Reset links expire after one day.
      </p>
    </AuthLayout>
  )
}
