import type { Page } from '@playwright/test'
import { ANSWER_TEXT } from './fixtures/agentdAnswers'
import { expect, test } from './fixtures/fakeBridge'

const NEW_ENTRY = 'index-NEWBUILD.js'

/** The server gets a newer build: the page, asked for by script, names another entry file. */
const shipNewBuild = async (page: Page, entryType: string) => {
  await page.route('/', async (route) => {
    if (route.request().isNavigationRequest()) return route.continue()
    const response = await route.fetch()
    const body = (await response.text()).replace(/index-[\w-]{8}\.js/, NEW_ENTRY)
    return route.fulfill({ response, body })
  })
  await page.route(`**/assets/${NEW_ENTRY}`, (route) =>
    route.fulfill({ contentType: entryType, body: '' })
  )
}

const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
const reloadButton = (page: Page) => page.getByRole('button', { name: /^(Reload|Neu laden)$/ })

test.beforeEach(async ({ page }) => {
  await page.goto('/?tab=t1')
  await expect(page.getByText(ANSWER_TEXT)).toBeVisible()
})

test('a resumed app offers the newer build', async ({ page }) => {
  await comeBack(page)
  await expect(reloadButton(page)).toHaveCount(0)

  await shipNewBuild(page, 'text/javascript')
  await comeBack(page)
  await expect(reloadButton(page)).toBeVisible()

  await page.unrouteAll({ behavior: 'wait' })
  const loaded = page.waitForEvent('load')
  await reloadButton(page).click()
  await loaded
  await expect(page.getByText(ANSWER_TEXT)).toBeVisible()
  await expect(reloadButton(page)).toHaveCount(0)
})

test('a half copied build is not offered', async ({ page }) => {
  await shipNewBuild(page, 'text/html')
  const asked = page.waitForResponse(`**/assets/${NEW_ENTRY}`)
  await comeBack(page)
  await asked
  await page.waitForTimeout(300)
  await expect(reloadButton(page)).toHaveCount(0)
})
