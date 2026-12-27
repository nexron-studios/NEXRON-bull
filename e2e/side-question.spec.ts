import { ANSWER_TEXT } from './fixtures/agentdAnswers'
import { expect, test } from './fixtures/fakeBridge'

test('a /btw question is answered beside the chat and leaves it alone', async ({ page }) => {
  await page.goto('/?tab=t1')
  await expect(page.getByText(ANSWER_TEXT)).toBeVisible()
  const composer = page.getByRole('combobox', { name: /Message to Claude|Nachricht an Claude/ })
  const card = page.getByRole('region', { name: /Side question|Zwischenfrage/ })

  await composer.fill('/btw')
  await composer.press('Enter')
  const field = card.getByRole('textbox')
  await expect(field).toBeFocused()

  await field.fill('On which day does a week start?')
  await field.press('Enter')
  await expect(card.getByText('Monday', { exact: true })).toBeVisible()
  // The answer is read from its question on, not from its end.
  await expect(card.getByText('On which day does a week start?')).toBeInViewport()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow, 'horizontal overflow in px').toBe(0)
  await field.press('Escape')
  await expect(card).toBeHidden()
  await expect(composer).toBeFocused()
  await expect(composer).toHaveValue('')
})
