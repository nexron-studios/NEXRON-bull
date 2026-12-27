import type { ChatMessage } from '../src/types/agentd.type'
import { MISSING_IMAGE, setHistory } from './fixtures/agentdAnswers'
import { expect, test } from './fixtures/fakeBridge'

const ANSWER: ChatMessage = {
  uuid: 'a1',
  role: 'assistant',
  at: new Date().toISOString(),
  blocks: [
    {
      type: 'text',
      text: [
        'The tray is done.',
        '![[render_tray.png]]\n![[render_bottles.png]]',
        '> [!info]- Details\n> ![[folded.png]]',
        `![[${MISSING_IMAGE}]]`,
        '> [!preview] See it\n> ![Side view](out/side.png)'
      ].join('\n\n')
    }
  ]
}

test.beforeEach(() => setHistory([ANSWER]))
test.afterEach(() => setHistory(null))

test('shows the pictures Claude embeds, in the text and in callouts', async ({ page }) => {
  await page.goto('/?tab=t1')
  const pictureOf = (name: string) =>
    page.getByRole('button', { name: new RegExp(`^(View ${name}|${name} ansehen)$`) })

  // Each picture is read once it scrolls into view.
  for (const name of ['Side view', 'render_bottles.png', 'render_tray.png']) {
    const place = page.locator(`[data-label="${name}"]`)
    await place.scrollIntoViewIfNeeded()
    await expect(pictureOf(name).locator('img')).toBeVisible()
  }
  const missing = page.locator(`[data-label="${MISSING_IMAGE}"]`)
  await missing.scrollIntoViewIfNeeded()
  await expect(missing).toContainText(/(Cannot show gone\.png|gone\.png lässt sich nicht anzeigen)/)
  await expect(page.getByText('![[')).toHaveCount(0)

  await expect(pictureOf('folded.png')).toHaveCount(0)
  await page.getByText('Details', { exact: true }).click()
  await expect(pictureOf('folded.png').locator('img')).toBeVisible()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow, 'horizontal overflow in px').toBe(0)

  await pictureOf('render_tray.png').click()
  await expect(page.getByRole('dialog').locator('img')).toBeVisible()
})

test('a picture in the chat opens to look at, the drawing tools come with a click', async ({
  page,
  isMobile
}) => {
  await page.goto('/?tab=t1')
  await page.locator('[data-label="Side view"]').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'View Side view' }).click()
  const preview = page.getByRole('dialog')
  await expect(preview.locator('img')).toBeVisible()
  await expect(preview.locator('canvas')).toHaveCount(0)
  await expect(preview.getByRole('button', { name: 'Pen' })).toHaveCount(0)
  if (!isMobile) await expect(preview.getByRole('textbox')).toHaveCount(0)

  await preview.getByRole('button', { name: 'Mark up' }).click()
  await expect(preview.locator('canvas')).toBeVisible()
  if (isMobile) return

  // Kept marks bring the tools along, for their own picture only.
  await preview.locator('canvas').click()
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await page.locator('[data-label="render_tray.png"]').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'View render_tray.png' }).click()
  await expect(preview.locator('img')).toBeVisible()
  await expect(preview.locator('canvas')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await page.getByRole('button', { name: 'View Side view' }).click()
  await expect(preview.locator('canvas')).toBeVisible()
  await preview.getByRole('button', { name: 'Discard' }).click()
  await expect(preview.locator('canvas')).toHaveCount(0)
})
