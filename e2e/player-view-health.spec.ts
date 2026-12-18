import { test, expect, type BrowserContext, type Page } from '@playwright/test'

const STORAGE_KEY = 'sf2e-combat'

function combatant(id: string, name: string, initiative: number, isPlayer: boolean, hp: number, tempHP = 0) {
  return {
    id, name, initiative, initiativeBonus: 0,
    currentHP: hp, maxHP: hp, tempHP, ac: 20,
    conditions: [], isPlayer, isActive: false, isDead: false, notes: '',
  }
}

const combat = {
  id: 'e2e-combat',
  name: 'E2E Skirmish',
  round: 1,
  turn: 0,
  isActive: true,
  createdAt: new Date().toISOString(),
  combatants: [
    combatant('p1', 'Aria Vex', 20, true, 30, 5),
    combatant('p2', 'Bolt Tanner', 15, true, 42),
    combatant('e1', 'Rust Drone', 10, false, 77),
    combatant('n1', 'Station Clerk', 5, false, 61),
  ],
}

/** Open the GM tracker on the combat tab with a seeded combat, plus a separate player-view tab in the same context. */
async function openGmAndPlayer(context: BrowserContext): Promise<{ gm: Page; player: Page }> {
  await context.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value)
    },
    [STORAGE_KEY, JSON.stringify(combat)],
  )
  const gm = await context.newPage()
  await gm.goto('/')
  await gm.getByRole('button', { name: /COMBAT/ }).first().click()
  await expect(gm.getByTestId('combatant-row').first()).toBeVisible()

  const player = await context.newPage()
  await player.goto('/#/combat/view')
  await expect(player.getByText('E2E SKIRMISH', { exact: false })).toBeVisible()
  return { gm, player }
}

const playerHp = (player: Page, name: string) =>
  player.locator('.initiative-row', { hasText: name }).getByTestId('player-hp')

async function adjustHp(gm: Page, name: string, amount: number, kind: 'damage' | 'heal') {
  const row = gm.locator(`[data-testid="combatant-row"][data-combatant-name="${name}"]`)
  await row.locator('.hp-input').fill(String(amount))
  await row.getByTitle(kind === 'damage' ? 'Apply damage' : 'Apply healing').click()
}

test.describe('player view health (GM tab + separate player tab)', () => {
  test('shows current / max HP for each player character', async ({ context }) => {
    const { player } = await openGmAndPlayer(context)
    await expect(playerHp(player, 'Aria Vex')).toContainText('30 / 30 HP')
    await expect(playerHp(player, 'Bolt Tanner')).toContainText('42 / 42 HP')
    await expect(player.getByTestId('player-hp')).toHaveCount(2)
  })

  test('updates live when the GM applies damage and healing', async ({ context }) => {
    const { gm, player } = await openGmAndPlayer(context)

    await adjustHp(gm, 'Bolt Tanner', 12, 'damage')
    await expect(playerHp(player, 'Bolt Tanner')).toContainText('30 / 42 HP')

    await adjustHp(gm, 'Bolt Tanner', 5, 'heal')
    await expect(playerHp(player, 'Bolt Tanner')).toContainText('35 / 42 HP')

    // Healing never exceeds max
    await adjustHp(gm, 'Bolt Tanner', 100, 'heal')
    await expect(playerHp(player, 'Bolt Tanner')).toContainText('42 / 42 HP')

    // Other player is untouched
    await expect(playerHp(player, 'Aria Vex')).toContainText('30 / 30 HP')
  })

  test('shows temp HP only while above 0', async ({ context }) => {
    const { gm, player } = await openGmAndPlayer(context)

    await expect(playerHp(player, 'Aria Vex').locator('.hp-temp')).toHaveText('+5 temp')
    await expect(playerHp(player, 'Bolt Tanner').locator('.hp-temp')).toHaveCount(0)

    // Damage is absorbed by temp HP first, so 5 damage removes temp and leaves HP alone
    await adjustHp(gm, 'Aria Vex', 5, 'damage')
    await expect(playerHp(player, 'Aria Vex')).toContainText('30 / 30 HP')
    await expect(playerHp(player, 'Aria Vex').locator('.hp-temp')).toHaveCount(0)
    await expect(playerHp(player, 'Aria Vex')).not.toContainText('temp')
  })

  test('never shows enemy or NPC HP on the player view', async ({ context }) => {
    const { gm, player } = await openGmAndPlayer(context)

    // Enemies/NPCs are listed by name, but without any HP display
    for (const name of ['Rust Drone', 'Station Clerk']) {
      const row = player.locator('.initiative-row', { hasText: name })
      await expect(row).toBeVisible()
      await expect(row.getByTestId('player-hp')).toHaveCount(0)
      await expect(row).not.toContainText(/HP|\d+\s*\/\s*\d+/)
    }
    await expect(player.getByText('77', { exact: false })).toHaveCount(0)
    await expect(player.getByText('61', { exact: false })).toHaveCount(0)

    // Still hidden after the GM damages an enemy
    await adjustHp(gm, 'Rust Drone', 10, 'damage')
    await expect(gm.locator('[data-combatant-name="Rust Drone"]')).toContainText('67')
    // Sync a player change to prove the view has refreshed since
    await adjustHp(gm, 'Aria Vex', 1, 'damage')
    await expect(playerHp(player, 'Aria Vex').locator('.hp-temp')).toHaveText('+4 temp')
    await expect(player.locator('body')).not.toContainText('67')
    await expect(player.locator('body')).not.toContainText('77')
    await expect(player.locator('.initiative-row', { hasText: 'Rust Drone' })).not.toContainText(/HP/)
  })
})

test.describe('player view HP bar', () => {
  test('renders a bar that follows HP changes', async ({ context }) => {
    const { gm, player } = await openGmAndPlayer(context)
    const bar = playerHp(player, 'Bolt Tanner').locator('.vitals')
    await expect(bar).toBeVisible()
    await expect(bar).toHaveClass(/vitals--healthy/)
    await expect(bar.locator('.vitals__fill')).toHaveCSS('width', /.+/)

    await adjustHp(gm, 'Bolt Tanner', 36, 'damage')
    await expect(bar).toHaveAttribute('aria-valuenow', '6')
    await expect(bar).toHaveClass(/vitals--critical/)
    // Fill eases to ~14% of the track
    await expect.poll(async () => {
      const fill = await bar.locator('.vitals__fill').boundingBox()
      const track = await bar.locator('.vitals__track').boundingBox()
      return fill && track ? Math.round((fill.width / track.width) * 100) : -1
    }).toBeLessThan(20)
  })
})
