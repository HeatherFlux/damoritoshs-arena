import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import HpBar from '../components/combat/HpBar.vue'
import { hpLevel, hpPercent } from '../utils/hpBar'

describe('hpBar utils', () => {
  it('calculates percent, clamped and safe for bad input', () => {
    expect(hpPercent(15, 30)).toBe(50)
    expect(hpPercent(40, 30)).toBe(100)
    expect(hpPercent(-5, 30)).toBe(0)
    expect(hpPercent(5, 0)).toBe(0)
  })
  it('maps thresholds to health levels', () => {
    expect(hpLevel(30, 30)).toBe('healthy')
    expect(hpLevel(16, 30)).toBe('healthy')
    expect(hpLevel(15, 30)).toBe('wounded')
    expect(hpLevel(8, 30)).toBe('wounded')
    expect(hpLevel(7, 30)).toBe('critical')
    expect(hpLevel(0, 30)).toBe('critical')
  })
})

function mockMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduce && q.includes('reduce'), media: q,
    addEventListener: () => {}, removeEventListener: () => {},
  }))
}

describe('HpBar', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

  it('renders fill width, readout and level class', () => {
    mockMotion(false)
    const w = mount(HpBar, { props: { current: 6, max: 30 } })
    expect(w.find('.vitals__fill').attributes('style')).toContain('width: 20%')
    expect(w.text()).toContain('6 / 30 HP')
    expect(w.classes()).toContain('vitals--critical')
    expect(w.attributes('aria-valuenow')).toBe('6')
    expect(w.find('[data-testid="vitals-status"]').text()).toBe('CRITICAL')
  })

  it('renders temp HP only when above 0', () => {
    mockMotion(false)
    const none = mount(HpBar, { props: { current: 10, max: 20, temp: 0 } })
    expect(none.find('[data-testid="vitals-temp"]').exists()).toBe(false)
    expect(none.text()).not.toContain('temp')
    const some = mount(HpBar, { props: { current: 10, max: 20, temp: 5 } })
    expect(some.find('[data-testid="vitals-temp"]').attributes('style')).toContain('width: 25%')
    expect(some.text()).toContain('+5 temp')
  })

  it('plays damage and heal effects on change', async () => {
    mockMotion(false)
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { cb(); return 0 })
    const w = mount(HpBar, { props: { current: 20, max: 30 } })
    await w.setProps({ current: 10 })
    await nextTick()
    expect(w.classes()).toContain('vitals--damage')
    await w.setProps({ current: 25 })
    await nextTick()
    expect(w.classes()).toContain('vitals--heal')
  })

  it('skips effects and flags reduced motion when preferred', async () => {
    mockMotion(true)
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { cb(); return 0 })
    const w = mount(HpBar, { props: { current: 20, max: 30 } })
    await nextTick()
    expect(w.classes()).toContain('vitals--reduced')
    await w.setProps({ current: 10 })
    await nextTick()
    expect(w.classes()).not.toContain('vitals--damage')
  })
})
