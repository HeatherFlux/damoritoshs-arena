// Captures docs/screenshots/hp-bars/*. Requires the dev server on :4173 (pnpm exec vite --port 4173).
import { chromium } from '@playwright/test'

const OUT = 'docs/screenshots/hp-bars'
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const KEY = 'sf2e-combat'

const mk = (id, name, init, isPlayer, cur, max, temp = 0) => ({
  id, name, initiative: init, initiativeBonus: 0, currentHP: cur, maxHP: max, tempHP: temp, ac: 20,
  conditions: [], isPlayer, isActive: false, isDead: false, notes: '',
})
const combat = (combatants) => ({
  id: 'shots', name: 'Reactor Core Breach', round: 2, turn: 1, isActive: true,
  createdAt: new Date().toISOString(), combatants,
})

const PCS = [
  mk('p1', 'Aria Vex', 24, true, 38, 38),
  mk('p2', 'Bolt Tanner', 21, true, 20, 44),
  mk('p3', 'Kiri Okonkwo', 18, true, 6, 32),
  mk('p4', 'Dr. Senna Rho', 15, true, 28, 30, 8),
]
const ENEMIES = [mk('e1', 'Rust Drone', 12, false, 77, 77), mk('e2', 'Core Warden', 9, false, 120, 120)]
const MORE = [
  mk('p5', 'Juno Pike', 13, true, 12, 40),
  mk('p6', 'Tox-7', 11, true, 51, 51),
  mk('p7', 'Mira Vale', 8, true, 3, 26, 4),
]

async function open(browser, c, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra })
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [KEY, JSON.stringify(c)])
  const player = await ctx.newPage()
  await player.goto(`${BASE}/#/combat/view`)
  await player.getByTestId('player-hp').first().waitFor()
  await player.waitForTimeout(1200)
  return { ctx, player }
}

const browser = await chromium.launch({ args: ['--no-sandbox'] })
const desk = { width: 1280, height: 800 }

let s = await open(browser, combat([PCS[0], ...ENEMIES]), desk)
await s.player.screenshot({ path: `${OUT}/01-single-player.png` }); await s.ctx.close()

s = await open(browser, combat([...PCS, ...ENEMIES]), desk)
await s.player.screenshot({ path: `${OUT}/02-four-players-mixed.png` }); await s.ctx.close()

s = await open(browser, combat([...PCS, ...MORE, ...ENEMIES]), { width: 1280, height: 900 })
await s.player.screenshot({ path: `${OUT}/03-full-table.png` }); await s.ctx.close()

s = await open(browser, combat([...PCS, ...MORE, ...ENEMIES]), { width: 390, height: 844 })
await s.player.screenshot({ path: `${OUT}/04-mobile.png` }); await s.ctx.close()

// Damage + heal sequence: GM tab applies HP changes, player tab captured at intervals.
const ctx = await browser.newContext({ viewport: desk })
await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [KEY, JSON.stringify(combat([...PCS, ...ENEMIES]))])
const gm = await ctx.newPage()
await gm.goto(BASE)
await gm.getByRole('button', { name: /COMBAT/ }).first().click()
await gm.getByTestId('combatant-row').first().waitFor()
const player = await ctx.newPage()
await player.goto(`${BASE}/#/combat/view`)
await player.getByTestId('player-hp').first().waitFor()
await player.waitForTimeout(1000)
const row = gm.locator('[data-testid="combatant-row"][data-combatant-name="Bolt Tanner"]')
const apply = async (n, kind) => {
  await row.locator('.hp-input').fill(String(n))
  await row.getByTitle(kind === 'damage' ? 'Apply damage' : 'Apply healing').click()
}
const frames = []
const shot = async (label, ms) => {
  await player.waitForTimeout(ms)
  const p = `${OUT}/seq-${String(frames.length).padStart(2, '0')}-${label}.png`
  await player.screenshot({ path: p, clip: { x: 0, y: 70, width: 1280, height: 420 } }); frames.push(p)
}
await shot('before', 0)
await apply(14, 'damage')
await shot('hit-glitch', 150); await shot('hit-trail', 350); await shot('hit-draining', 400); await shot('hit-settled', 1200)
await apply(10, 'heal')
await shot('heal-pulse', 200); await shot('heal-settled', 1200)
console.log(frames.join('\n'))
await ctx.close(); await browser.close()
