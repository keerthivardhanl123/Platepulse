import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, CheckCircle2, HandHeart, PackageCheck, ShieldCheck, XCircle } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { Badge, Button, Card } from '../components/ui'
import {
  ApiError,
  operationsApi,
  type NgoProfile,
  type SurplusFoodOffer,
} from '../services/api'

export function RecoveryPage() {
  const { user } = useAuth()
  const [offers, setOffers] = useState<SurplusFoodOffer[]>([])
  const [ngoProfiles, setNgoProfiles] = useState<NgoProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [pendingId, setPendingId] = useState<number | null>(null)

  const [foodItem, setFoodItem] = useState('')
  const [quantityKg, setQuantityKg] = useState('')
  const [preparedAt, setPreparedAt] = useState('')
  const [availableAt, setAvailableAt] = useState('')
  const [deadline, setDeadline] = useState('')
  const [holdingInformation, setHoldingInformation] = useState('')
  const [packagingDetails, setPackagingDetails] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const nextOffers = await operationsApi.surplusOffers.list()
      setOffers(nextOffers)
      if (user?.role === 'campus_admin') {
        const response = await operationsApi.ngos.list()
        setNgoProfiles(response.profiles)
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load recovery records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      void load()
    } else {
      setLoading(false)
    }
  }, [user])

  async function runAction(id: number, action: () => Promise<SurplusFoodOffer>) {
    setPendingId(id)
    setError('')
    setSuccess('')
    try {
      await action()
      await load()
      setSuccess('Recovery action completed.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Recovery action could not be completed.')
    } finally {
      setPendingId(null)
    }
  }

  async function createOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    try {
      await operationsApi.surplusOffers.create({
        food_item: foodItem,
        quantity_kg: quantityKg,
        prepared_at: new Date(preparedAt).toISOString(),
        available_at: new Date(availableAt).toISOString(),
        collection_deadline: new Date(deadline).toISOString(),
        packaging_details: packagingDetails,
        holding_information: holdingInformation,
      })
      setFoodItem('')
      setQuantityKg('')
      setPreparedAt('')
      setAvailableAt('')
      setDeadline('')
      setPackagingDetails('')
      setHoldingInformation('')
      await load()
      setSuccess('Surplus offer saved as a draft.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not create the surplus offer.')
    }
  }

  async function approveNgo(profile: NgoProfile) {
    if (!user?.campus) return
    setPendingId(profile.id)
    setError('')
    try {
      await operationsApi.ngos.approve(profile.id, [user.campus.id])
      await load()
      setSuccess(`${profile.organizationName} was approved.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not approve the NGO.')
    } finally {
      setPendingId(null)
    }
  }

  async function rejectNgo(profile: NgoProfile) {
    setPendingId(profile.id)
    setError('')
    try {
      await operationsApi.ngos.reject(profile.id, 'Profile did not meet the campus verification requirements.')
      await load()
      setSuccess(`${profile.organizationName} was rejected.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reject the NGO.')
    } finally {
      setPendingId(null)
    }
  }

  if (loading) {
    return (
      <div aria-busy="true">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-[#dde7df]" />
        <div className="mt-6 h-80 animate-pulse rounded-2xl bg-[#e6ece7]" />
      </div>
    )
  }

  if (!user) {
    return (
      <div>
        <p className="text-sm text-[#71837a]">Recovery workspace</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Surplus food recovery</h1>
        <Card className="mt-5 p-6">
          <h2 className="font-semibold">Sign in to manage recovery</h2>
          <p className="mt-2 text-sm leading-6 text-[#687c72]">Verified NGO partners and campus staff can view and manage available offers.</p>
        </Card>
      </div>
    )
  }

  const isNgo = user.role === 'ngo_partner'
  const isKitchen = user.role === 'kitchen_staff' || user.role === 'campus_admin'

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-[#71837a]">Human-reviewed recovery</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{isNgo ? 'NGO recovery dashboard' : 'Surplus recovery management'}</h1>
          <p className="mt-2 text-sm text-[#687c72]">{isNgo ? 'View available offers and manage confirmed collections.' : `Campus recovery records${user.campus ? ` · ${user.campus.name}` : ''}.`}</p>
        </div>
        <Badge>{isNgo ? 'Verified partner' : 'Campus operations'}</Badge>
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-[#e9cbc5] bg-[#fff4f1] px-4 py-3 text-sm text-[#8a3d31]">{error}</p>}
      {success && <p role="status" className="mt-5 rounded-xl border border-[#cfe0c8] bg-[#f0f7eb] px-4 py-3 text-sm text-[#335d3f]">{success}</p>}

      {isKitchen && (
        <Card className="mt-5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[#eef7e8] text-[#4f7d43]"><PackageCheck size={19} /></span>
            <div>
              <h2 className="text-lg font-semibold">Create a surplus offer</h2>
              <p className="mt-1 text-sm text-[#6b7d73]">All safety approval remains a responsible human review; PlatePulse does not certify food safety.</p>
            </div>
          </div>
          <form onSubmit={createOffer} className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <input aria-label="Food item" className="h-11 rounded-xl border border-[#ced8d1] px-3 text-sm" required value={foodItem} onChange={(event) => setFoodItem(event.target.value)} placeholder="Food item" />
            <input aria-label="Quantity in kilograms" type="number" min="0.001" step="0.001" className="h-11 rounded-xl border border-[#ced8d1] px-3 text-sm" required value={quantityKg} onChange={(event) => setQuantityKg(event.target.value)} placeholder="Quantity (kg)" />
            <input aria-label="Prepared timestamp" type="datetime-local" className="h-11 rounded-xl border border-[#ced8d1] px-3 text-sm" required value={preparedAt} onChange={(event) => setPreparedAt(event.target.value)} />
            <input aria-label="Available timestamp" type="datetime-local" className="h-11 rounded-xl border border-[#ced8d1] px-3 text-sm" required value={availableAt} onChange={(event) => setAvailableAt(event.target.value)} />
            <input aria-label="Collection deadline" type="datetime-local" className="h-11 rounded-xl border border-[#ced8d1] px-3 text-sm" required value={deadline} onChange={(event) => setDeadline(event.target.value)} />
            <input aria-label="Packaging details" className="h-11 rounded-xl border border-[#ced8d1] px-3 text-sm" value={packagingDetails} onChange={(event) => setPackagingDetails(event.target.value)} placeholder="Packaging details" />
            <textarea aria-label="Holding information" className="min-h-24 rounded-xl border border-[#ced8d1] px-3 py-3 text-sm md:col-span-2 xl:col-span-3" value={holdingInformation} onChange={(event) => setHoldingInformation(event.target.value)} placeholder="Human-recorded preparation and holding information" />
            <div className="xl:col-span-3"><Button type="submit">Save draft offer</Button></div>
          </form>
        </Card>
      )}

      {user.role === 'campus_admin' && (
        <Card className="mt-5 overflow-hidden">
          <div className="border-b border-[#e1e7e2] p-5 sm:p-6">
            <h2 className="text-lg font-semibold">NGO partner verification</h2>
            <p className="mt-1 text-sm text-[#6b7d73]">Approve or reject responsible partner access.</p>
          </div>
          {ngoProfiles.length ? (
            <div className="divide-y divide-[#e5ebe6]">
              {ngoProfiles.map((profile) => (
                <div key={profile.id} className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div>
                    <p className="font-semibold">{profile.organizationName}</p>
                    <p className="mt-1 text-sm text-[#6b7d73]">{profile.contactEmail} · {profile.verificationStatus}</p>
                  </div>
                  {profile.verificationStatus === 'pending' && (
                    <div className="flex gap-2">
                      <Button disabled={pendingId === profile.id} onClick={() => void approveNgo(profile)}>Approve</Button>
                      <button type="button" disabled={pendingId === profile.id} onClick={() => void rejectNgo(profile)} className="min-h-11 rounded-xl border border-[#dfc7c1] px-4 text-sm font-semibold text-[#8a4439] hover:bg-[#fff4f1]">Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : <p className="p-6 text-sm text-[#687c72]">No pending or campus-assigned NGO profiles.</p>}
        </Card>
      )}

      <section className="mt-5 grid gap-5 lg:grid-cols-2" aria-label="Surplus food offers">
        {offers.map((offer) => (
          <Card key={offer.id} className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <span className="grid size-11 place-items-center rounded-xl bg-[#eef7e8] text-[#4f7d43]"><HandHeart size={20} /></span>
              <span className="rounded-full bg-[#edf3ee] px-3 py-1 text-xs font-semibold text-[#52685b]">{offer.status.replaceAll('_', ' ')}</span>
            </div>
            <h2 className="mt-5 text-xl font-semibold">{offer.food_item}</h2>
            <p className="mt-2 text-sm text-[#687c72]">{offer.quantity_kg} kg · Deadline {new Date(offer.collection_deadline).toLocaleString('en-IN')}</p>
            {offer.holding_information && <p className="mt-4 rounded-xl bg-[#f7f9f6] p-3 text-xs leading-5 text-[#52685b]">{offer.holding_information}</p>}

            {isKitchen && (
              <div className="mt-5 flex flex-wrap gap-2">
                {offer.status === 'DRAFT' && (
                  <Button disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.submit(offer.id))}>Submit for review</Button>
                )}
                {offer.status === 'PENDING_APPROVAL' && (
                  <>
                    <Button disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.review(offer.id, {
                      food_identified: true,
                      allergen_information_available: true,
                      package_integrity_checked: true,
                      contamination_risk_reviewed: true,
                      human_reviewer_notes: 'Reviewed by authorized campus staff.',
                      preparation_information: 'Preparation information recorded by campus staff.',
                      holding_information: offer.holding_information,
                      decision: 'APPROVED',
                    }))}><ShieldCheck size={16} /> Human approve</Button>
                    <button type="button" disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.review(offer.id, {
                      food_identified: true,
                      allergen_information_available: true,
                      package_integrity_checked: false,
                      contamination_risk_reviewed: true,
                      human_reviewer_notes: 'Human reviewer rejected or flagged the offer.',
                      preparation_information: 'Preparation information recorded by campus staff.',
                      holding_information: offer.holding_information,
                      decision: 'REJECTED',
                    }))} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#dfc7c1] px-4 text-sm font-semibold text-[#8a4439]"><XCircle size={16} /> Reject</button>
                  </>
                )}
                {offer.status === 'COLLECTED' && (
                  <Button disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.handover(offer.id))}><CheckCircle2 size={16} /> Confirm handover</Button>
                )}
                {!['HANDED_OVER', 'REJECTED', 'EXPIRED', 'CANCELLED'].includes(offer.status) && offer.status !== 'COLLECTED' && (
                  <button type="button" disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.cancel(offer.id, 'Cancelled by campus staff.'))} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-[#8a4439] hover:bg-[#fff4f1]">Cancel</button>
                )}
              </div>
            )}

            {isNgo && (
              <div className="mt-5 flex flex-wrap gap-2">
                {offer.status === 'AVAILABLE' && (
                  <Button disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.claim(offer.id))}>Accept offer</Button>
                )}
                {offer.status === 'CLAIMED' && (
                  <>
                    <Button disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.schedule(offer.id, {
                      collection_scheduled_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                      collection_contact_name: user.name,
                      collection_contact_phone: 'Contact details recorded in NGO profile',
                    }))}><CalendarDays size={16} /> Schedule collection</Button>
                    <button type="button" disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.decline(offer.id, 'NGO declined the offer.'))} className="min-h-11 rounded-xl border border-[#dfc7c1] px-4 text-sm font-semibold text-[#8a4439]">Decline</button>
                  </>
                )}
                {offer.status === 'COLLECTION_SCHEDULED' && (
                  <Button disabled={pendingId === offer.id} onClick={() => void runAction(offer.id, () => operationsApi.surplusOffers.collect(offer.id))}>Confirm collection</Button>
                )}
              </div>
            )}
          </Card>
        ))}
        {!offers.length && (
          <Card className="p-6 lg:col-span-2">
            <p className="font-semibold">No recovery offers are available.</p>
            <p className="mt-2 text-sm text-[#687c72]">Offers appear after campus staff submit and responsibly approve them.</p>
          </Card>
        )}
      </section>
    </div>
  )
}
