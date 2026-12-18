const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  readonly status?: number
  readonly errors?: Record<string, string[]>

  constructor(message: string, status?: number, errors?: Record<string, string[]>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

let csrfToken: string | null = null

type JsonRecord = Record<string, unknown>

async function responseJson(response: Response): Promise<JsonRecord> {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(`The account service returned an unexpected response (${response.status}).`, response.status)
  }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new ApiError(`The account service returned invalid JSON (${response.status}).`, response.status)
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new ApiError(`The account service returned an invalid response (${response.status}).`, response.status)
  }
  return data as JsonRecord
}

function responseErrorFromUnknown(response: Response): ApiError {
  if (response.status === 401) return new ApiError('Your session has expired. Sign in again.', response.status)
  if (response.status === 403) return new ApiError('You do not have permission to perform this action.', response.status)
  if (response.status === 404) return new ApiError('The requested resource was not found.', response.status)
  return new ApiError(`Request failed (${response.status}).`, response.status)
}

function extractErrors(data: JsonRecord): Record<string, string[]> | undefined {
  const candidate = data.errors
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return undefined

  return Object.fromEntries(
    Object.entries(candidate).flatMap(([key, value]) => {
      if (!Array.isArray(value) || !value.every((message) => typeof message === 'string')) return []
      return [[key, value]]
    }),
  )
}

function responseError(data: JsonRecord, response: Response): ApiError {
  return new ApiError(
    typeof data.error === 'string' ? data.error : `Request failed (${response.status}).`,
    response.status,
    extractErrors(data),
  )
}

export async function getCsrfToken(forceRefresh = false): Promise<string> {
  if (csrfToken && !forceRefresh) return csrfToken

  const response = await fetch(`${API_BASE_URL}/api/auth/csrf/`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  const data = await responseJson(response)
  if (!response.ok) throw responseError(data, response)
  if (typeof data.csrfToken !== 'string') {
    throw new ApiError('The account service did not provide a CSRF token.', response.status)
  }
  csrfToken = data.csrfToken
  return csrfToken
}

export async function authGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  const data = await responseJson(response)
  if (!response.ok) throw responseError(data, response)
  return data as T
}

export async function authPost<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const token = await getCsrfToken()
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRFToken': token,
    },
    body: JSON.stringify(payload),
  })

  const data = await responseJson(response)
  if (!response.ok) throw responseError(data, response)
  if (path === '/api/auth/login/' || path === '/api/auth/register/') {
    csrfToken = null
    await getCsrfToken(true)
  }
  if (path === '/api/auth/logout/') csrfToken = null
  return data as T
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) {
      const data = await responseJson(response)
      throw responseError(data, response)
    }
    throw responseErrorFromUnknown(response)
  }

  return response.json() as Promise<T>
}

export async function apiPost<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const token = await getCsrfToken()
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRFToken': token,
    },
    body: JSON.stringify(payload),
  })
  const data = await responseJson(response)
  if (!response.ok) throw responseError(data, response)
  return data as T
}

export async function apiPatch<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const token = await getCsrfToken()
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRFToken': token,
    },
    body: JSON.stringify(payload),
  })
  const data = await responseJson(response)
  if (!response.ok) throw responseError(data, response)
  return data as T
}

export type MealSession = {
  id: number
  campus_id: number
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snacks'
  meal_date: string
  check_in_cutoff: string
  created_at: string
}

export type MealIntention = {
  id: number
  campus_id: number
  meal_session: number
  meal_date: string
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snacks'
  intention: 'yes' | 'no' | 'unsure'
  created_at: string
  updated_at: string
}

export type MealIntentionAggregate = {
  id: number
  meal_date: string
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snacks'
  yes_count: number
  no_count: number
  unsure_count: number
  total_count: number
}

export type MenuItem = {
  id: number
  campus_id: number
  name: string
  description: string
  created_at: string
}

export type ProductionRecord = {
  id: number
  campus_id: number
  meal_session: number
  menu_item: number
  measured_at: string
  created_at: string
  food_prepared_kg: string
}

export type ConsumptionRecord = {
  id: number
  campus_id: number
  meal_session: number
  menu_item: number
  measured_at: string
  created_at: string
  food_served_kg: string
}

export type WasteRecord = {
  id: number
  campus_id: number
  meal_session: number
  menu_item: number
  measured_at: string
  created_at: string
  unserved_surplus_kg: string
  plate_waste_kg: string
}

export type SurplusFoodOffer = {
  id: number
  campus_id: number
  meal_session: number | null
  menu_item: number | null
  food_item: string
  quantity_kg: string
  prepared_at: string
  available_at: string
  collection_deadline: string
  packaging_details: string
  holding_information: string
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'AVAILABLE' | 'CLAIMED' | 'COLLECTION_SCHEDULED' | 'COLLECTED' | 'HANDED_OVER' | 'REJECTED' | 'EXPIRED' | 'CANCELLED'
  created_at: string
  updated_at: string
  claim?: {
    id: number
    ngoOrganizationName: string
    claimedAt: string
    collectionScheduledAt: string | null
    collectionContactName: string
    collectionContactPhone: string
    collectionConfirmedAt: string | null
    handoverConfirmedAt: string | null
  } | null
  safetyReview?: unknown
  statusHistory?: unknown[]
}

export type NgoProfile = {
  id: number
  organizationName: string
  registrationNumber: string
  contactName: string
  contactEmail: string
  contactPhone: string
  serviceCities: string
  serviceLocations: string
  verificationStatus: 'pending' | 'verified' | 'rejected' | 'suspended'
  campusIds: number[]
  verifiedAt: string | null
  rejectionReason: string
  accountActive: boolean
}

export const operationsApi = {
  meals: {
    list: () => apiGet<MealSession[]>('/api/v1/meals/'),
    create: (payload: Record<string, unknown>) => apiPost<MealSession>('/api/v1/meals/', payload),
  },
  intentions: {
    list: () => apiGet<Array<MealIntention | MealIntentionAggregate>>('/api/v1/meal-intentions/'),
    create: (payload: Record<string, unknown>) => apiPost<MealIntention>('/api/v1/meal-intentions/', payload),
    update: (id: number, intention: 'yes' | 'no' | 'unsure') =>
      apiPatch<MealIntention>(`/api/v1/meal-intentions/${id}/`, { intention }),
  },
  menuItems: {
    list: () => apiGet<MenuItem[]>('/api/v1/kitchen/menu-items/'),
    create: (payload: Record<string, unknown>) => apiPost<MenuItem>('/api/v1/kitchen/menu-items/', payload),
    update: (id: number, payload: Record<string, unknown>) => apiPatch<MenuItem>(`/api/v1/kitchen/menu-items/${id}/`, payload),
  },
  production: {
    list: () => apiGet<ProductionRecord[]>('/api/v1/kitchen/production/'),
    create: (payload: Record<string, unknown>) => apiPost<ProductionRecord>('/api/v1/kitchen/production/', payload),
    update: (id: number, payload: Record<string, unknown>) => apiPatch<ProductionRecord>(`/api/v1/kitchen/production/${id}/`, payload),
  },
  consumption: {
    list: () => apiGet<ConsumptionRecord[]>('/api/v1/kitchen/consumption/'),
    create: (payload: Record<string, unknown>) => apiPost<ConsumptionRecord>('/api/v1/kitchen/consumption/', payload),
    update: (id: number, payload: Record<string, unknown>) => apiPatch<ConsumptionRecord>(`/api/v1/kitchen/consumption/${id}/`, payload),
  },
  waste: {
    list: () => apiGet<WasteRecord[]>('/api/v1/kitchen/waste/'),
    create: (payload: Record<string, unknown>) => apiPost<WasteRecord>('/api/v1/kitchen/waste/', payload),
    update: (id: number, payload: Record<string, unknown>) => apiPatch<WasteRecord>(`/api/v1/kitchen/waste/${id}/`, payload),
  },
  surplusOffers: {
    list: () => apiGet<SurplusFoodOffer[]>('/api/v1/surplus-offers/'),
    create: (payload: Record<string, unknown>) => apiPost<SurplusFoodOffer>('/api/v1/surplus-offers/', payload),
    update: (id: number, payload: Record<string, unknown>) => apiPatch<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/`, payload),
    submit: (id: number) => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/submit/`, {}),
    review: (id: number, payload: Record<string, unknown>) => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/review/`, payload),
    claim: (id: number) => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/claim/`, {}),
    decline: (id: number, note = '') => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/decline/`, { note }),
    schedule: (id: number, payload: Record<string, unknown>) => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/schedule/`, payload),
    collect: (id: number) => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/collect/`, {}),
    handover: (id: number) => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/handover/`, {}),
    cancel: (id: number, note = '') => apiPost<SurplusFoodOffer>(`/api/v1/surplus-offers/${id}/cancel/`, { note }),
  },
  ngos: {
    list: () => apiGet<{ profiles: NgoProfile[] }>('/api/v1/ngos/'),
    approve: (id: number, campusIds: number[]) => apiPost<{ profile: NgoProfile }>(`/api/v1/ngos/${id}/approve/`, { campusIds }),
    reject: (id: number, reason: string) => apiPost<{ profile: NgoProfile }>(`/api/v1/ngos/${id}/reject/`, { reason }),
  },
}

export const dashboardApi = {
  getSummary: () => apiGet<unknown>('/api/dashboard/summary'),
}
