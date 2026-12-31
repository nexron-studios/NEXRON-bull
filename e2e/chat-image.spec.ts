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

test('a click beside the picture closes the preview, one on it or on the tools does not', async ({
  page,
  isMobile
}) => {
  await page.goto('/?tab=t1')
  await page.locator('[data-label="Side view"]').scrollIntoViewIfNeeded()
  const open = page.getByRole('button', { name: 'View Side view' })
  const preview = page.getByRole('dialog')
  const picture = preview.locator('img')
  /** Beside the picture on a wide window, above it on a phone */
  const beside = async (): Promise<[number, number]> => {
    const box = await picture.boundingBox()
    if (!box) throw new Error('the picture has no box')
    return isMobile ? [box.x + box.width / 2, box.y - 20] : [box.x - 40, box.y + box.height / 2]
  }

  await open.click()
  await expect(picture).toBeVisible()
  // The preview zooms in while it opens; its boxes hold only afterwards.
  await page.waitForTimeout(400)
  await picture.click()
  await expect(picture).toBeVisible()
  await page.mouse.click(...(await beside()))
  await expect(preview).toHaveCount(0)
  if (isMobile) return

  await open.click()
  await preview.getByRole('button', { name: 'Mark up' }).click()
  const canvas = preview.locator('canvas')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(400)

  // A stroke drawn off the picture ends beside it, and is no click there.
  await canvas.hover()
  await page.mouse.down()
  await page.mouse.move(...(await beside()), { steps: 5 })
  await page.mouse.up()
  await expect(preview.getByRole('button', { name: 'Undo' })).toBeEnabled()

  // The click that ends a note or closes the list of notes does only that.
  await preview.getByRole('button', { name: 'Pin' }).click()
  await canvas.click()
  const note = page.getByRole('textbox', { name: 'Note on this spot', exact: true })
  await note.fill('here')
  await page.mouse.click(...(await beside()))
  await expect(note).toHaveCount(0)
  await expect(canvas).toBeVisible()
  const list = preview.getByRole('button', { name: 'Notes 1' })
  await list.click()
  await expect(page.getByRole('listitem').getByRole('textbox')).toHaveCount(1)
  // The list listens for clicks outside only from the task after it appears.
  await page.waitForTimeout(150)
  await page.mouse.click(...(await beside()))
  await expect(list).toHaveAttribute('aria-expanded', 'false')
  await expect(canvas).toBeVisible()

  await canvas.click({ button: 'right' })
  const copy = page.getByRole('menuitem', { name: 'Copy image' })
  await expect(copy).toBeVisible()
  await page.waitForTimeout(150)
  await page.mouse.click(...(await beside()))
  await expect(copy).toHaveCount(0)
  await expect(canvas).toBeVisible()

  await page.mouse.click(...(await beside()))
  await expect(preview).toHaveCount(0)
})

test('a double click on a picture in the chat leaves the preview open', async ({
  page,
  isMobile
}) => {
  test.skip(isMobile, 'a finger does not double click')
  await page.goto('/?tab=t1')
  const open = page.getByRole('button', { name: 'View Side view' })
  await open.scrollIntoViewIfNeeded()
  const box = await open.boundingBox()
  if (!box) throw new Error('the picture has no box')
  // Time for the preview to open in between, as with a real hand.
  await page.mouse.dblclick(box.x + 4, box.y + 4, { delay: 60 })
  await page.waitForTimeout(400)
  const picture = await page.getByRole('dialog').locator('img').boundingBox()
  if (!picture) throw new Error('the preview is closed')
  expect(box.x + 4 < picture.x || box.y + 4 < picture.y, 'the click was beside it').toBe(true)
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

test('two fingers enlarge the picture around the place between them', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 640, 'phones only')
  await page.goto('/?tab=t1')
  await page.locator('[data-label="Side view"]').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'View Side view' }).click()
  const preview = page.getByRole('dialog')
  const picture = preview.locator('img')
  await expect(picture).toBeVisible()
  // The preview zooms in while it opens; its boxes hold only afterwards.
  await page.waitForTimeout(400)
  const boxOf = async () => {
    const box = await picture.boundingBox()
    if (!box) throw new Error('the picture has no box')
    return box
  }
  const fitted = await boxOf()
  const at = { x: fitted.x + fitted.width * 0.75, y: fitted.y + fitted.height * 0.5 }

  // Plain events that carry touches: Playwright has no pinch, and WebKit cannot construct touches.
  const pinch = (spreads: number[]) =>
    picture.evaluate(
      async (el, { x, y, spreads }) => {
        const send = (type: string, xs: number[]) =>
          el.dispatchEvent(
            Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
              touches: xs.map((by) => ({ clientX: x + by, clientY: y }))
            })
          )
        const [first = 0, ...rest] = spreads
        send('touchstart', [-first, first])
        for (const spread of rest) {
          send('touchmove', [-spread, spread])
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
        // A third finger comes, and one of the first two goes: the picture must not jump.
        const last = rest.at(-1) ?? first
        send('touchstart', [-last, last, last * 3])
        send('touchend', [-last, last * 3])
        send('touchmove', [-last, last * 3])
        await new Promise((resolve) => requestAnimationFrame(resolve))
        send('touchend', [])
      },
      { ...at, spreads }
    )

  await pinch([20, 40, 60, 80])
  const enlarged = await boxOf()
  expect(enlarged.width / fitted.width).toBeCloseTo(4, 1)
  expect(Math.abs(enlarged.x + enlarged.width * 0.75 - at.x)).toBeLessThan(2)

  // The button is the way without a gesture.
  await preview.getByRole('button', { name: 'Zoom out' }).tap()
  await expect.poll(async () => Math.round((await boxOf()).width)).toBe(Math.round(fitted.width))
  await preview.getByRole('button', { name: 'Zoom in' }).tap()
  await expect.poll(async () => (await boxOf()).width / fitted.width).toBeCloseTo(3, 1)

  // Let go just above the fitted size is the fitted size, or paging by swipe would stay off.
  await preview.getByRole('button', { name: 'Zoom out' }).tap()
  await expect.poll(async () => Math.round((await boxOf()).width)).toBe(Math.round(fitted.width))
  await pinch([50, 51])
  await expect(preview.getByRole('button', { name: 'Zoom in' })).toBeVisible()

  // Closed while it still grows, it opens fitted again.
  await preview.getByRole('button', { name: 'Zoom in' }).evaluate((zoomIn: HTMLElement) => {
    zoomIn.click()
    requestAnimationFrame(() =>
      zoomIn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    )
  })
  await expect(preview).toHaveCount(0)
  await page.getByRole('button', { name: 'View Side view' }).click()
  await expect(preview.getByRole('button', { name: 'Zoom in' })).toBeVisible()

  // Drawing happens on the whole picture.
  await preview.getByRole('button', { name: 'Mark up' }).tap()
  await expect(preview.locator('canvas')).toBeVisible()
  await expect.poll(async () => (await boxOf()).width).toBeLessThanOrEqual(fitted.width)
})
