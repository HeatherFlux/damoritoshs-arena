export type HpLevel = 'healthy' | 'wounded' | 'critical'

/** Percentage (0-100) of `value` out of `max`, clamped. Zero/invalid max gives 0. */
export function hpPercent(value: number, max: number): number {
  if (!(max > 0) || !(value > 0)) return 0
  return Math.min(100, (value / max) * 100)
}

/** Health tier: critical at or below 25%, wounded at or below 50%, otherwise healthy. */
export function hpLevel(current: number, max: number): HpLevel {
  const pct = hpPercent(current, max)
  if (pct <= 25) return 'critical'
  if (pct <= 50) return 'wounded'
  return 'healthy'
}
