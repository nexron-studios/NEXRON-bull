import type { ChatMessage } from '../src/types/agentd.type'
import { setHistory } from './fixtures/agentdAnswers'
import { expect, test } from './fixtures/fakeBridge'

// Nothing in here has a place to break, so each once pulled its message wider than the phone.
const LONG_PATH = `C:\\dev\\projects\\demo-app\\${'CalendarMonthView'.repeat(6)}.vue`
const PROSE =
  'The month view starts on Monday and shows six rows, so every month has the same height.'

const ANSWERS: Record<string, string> = {
  path: `${PROSE}\n\nIt is in \`${LONG_PATH}\`.`,
  link: `${PROSE}\n\nhttps://example.com/${'calendarmonth'.repeat(8)}`,
  code: `${PROSE}\n\n\`\`\`ts\nconst path = '${LONG_PATH}'\n\`\`\``,
  table: `${PROSE}\n\n| File | Kind | Path |\n| --- | --- | --- |\n| Month | View | \`${LONG_PATH}\` |`,
  callout: `${PROSE}\n\n> [!todo] Open\n> - **Phone:** ${PROSE}\n> - \`${LONG_PATH}\``
}

const at = new Date().toISOString()
const HISTORY: ChatMessage[] = [
  { uuid: 'u1', role: 'user', at, blocks: [{ type: 'text', text: `${PROSE} ${LONG_PATH}` }] },
  {
    uuid: 'u2',
    role: 'user',
    at,
    blocks: [{ type: 'command', name: '/add-dir', args: LONG_PATH }]
  },
  {
    uuid: 'u3',
    role: 'user',
    at,
    blocks: [{ type: 'command_output', text: `Added ${LONG_PATH}` }]
  },
  // A turn each: Bull keeps only the last answer of a turn in full.
  ...Object.entries(ANSWERS).flatMap(([kind, text]): ChatMessage[] => [
    { uuid: `q-${kind}`, role: 'user', at, blocks: [{ type: 'text', text: `And the ${kind}?` }] },
    { uuid: `a-${kind}`, role: 'assistant', at, blocks: [{ type: 'text', text }] }
  ])
]

test.beforeEach(() => setHistory(HISTORY))
test.afterEach(() => setHistory(null))

test('no message is wider than the chat', async ({ page }) => {
  await page.goto('/?tab=t1')
  const messages = page.locator('[data-search-key]')
  await expect(messages).toHaveCount(HISTORY.length)
  // The frame of a message clips what sticks out, so the page itself never overflows.
  for (const message of await messages.all()) {
    await message.scrollIntoViewIfNeeded()
    const overflow = await message.evaluate((frame) => frame.scrollWidth - frame.clientWidth)
    expect.soft(overflow, (await message.innerText()).slice(-60)).toBeLessThanOrEqual(0)
  }
  // What cannot wrap scrolls inside its own frame.
  for (const frame of ['.md-table', '.code-block code']) {
    const hidden = await page.locator(frame).evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(hidden, `px to scroll in ${frame}`).toBeGreaterThan(0)
  }
})
