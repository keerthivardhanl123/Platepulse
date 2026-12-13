export type DemandPoint = {
  day: string
  planned: number
  actual: number
}

export type Kpi = {
  label: string
  value: number
  suffix?: string
  change: string
  intent: 'positive' | 'neutral'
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
  { label: 'Meal intentions', value: 486, change: '+12% this week', intent: 'positive' },
  { label: 'Preparation guide', value: 512, change: 'Illustrative quantity', intent: 'neutral' },
  { label: 'Food saved', value: 76, suffix: 'kg', change: '+18 kg this week', intent: 'positive' },
  { label: 'Surplus recovered', value: 68, suffix: '%', change: 'Demo recovery rate', intent: 'positive' },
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
