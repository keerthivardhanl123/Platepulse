export type DemandPoint = {
  day: string
  planned: number
  actual: number
}

export type Kpi = {
  label: string
  value: number
  unit: string
  period: string
  trend: string
  direction: 'up' | 'steady'
}

export const demoDemand: DemandPoint[] = [
  { day: 'Mon', planned: 420, actual: 398 },
  { day: 'Tue', planned: 455, actual: 441 },
  { day: 'Wed', planned: 490, actual: 472 },
  { day: 'Thu', planned: 525, actual: 506 },
  { day: 'Fri', planned: 560, actual: 543 },
  { day: 'Sat', planned: 470, actual: 451 },
  { day: 'Sun', planned: 390, actual: 376 },
]

export const demoRecovery = [
  { name: 'Recovered', value: 68 },
  { name: 'Available', value: 32 },
]

export const demoKpis: Kpi[] = [
  { label: 'Meal intentions', value: 486, unit: 'meals', period: 'This demo week', trend: '+12% vs prior demo week', direction: 'up' },
  { label: 'Preparation guide', value: 512, unit: 'meals', period: 'Today · lunch window', trend: '26 above demo intentions', direction: 'up' },
  { label: 'Food saved', value: 76, unit: 'kg', period: 'This demo week', trend: '+18 kg vs prior demo week', direction: 'up' },
  { label: 'Surplus recovered', value: 68, unit: '%', period: 'Illustrative sample', trend: 'Share of demo surplus', direction: 'steady' },
]

export const demoActivity = [
  { title: 'Lunch preparation guide updated', detail: 'Demo quantities refreshed for 512 meals', time: '12 min ago' },
  { title: 'Surplus recovery reviewed', detail: '18 kg marked for safe recovery', time: '1 hr ago' },
  { title: 'Intention window closed', detail: '486 optional student intentions collected', time: '3 hrs ago' },
]

export const demoMeals = [
  { name: 'Garden bowl', intention: 168, guide: 172, leftovers: 11 },
  { name: 'Herb rice & lentils', intention: 142, guide: 148, leftovers: 9 },
  { name: 'Roasted vegetable pasta', intention: 176, guide: 192, leftovers: 18 },
]
