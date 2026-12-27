import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentdEvent, AgentdRequest } from '@/types/agentd.type'
import { newTab } from '@/utils/chatTab'
import { useChatStore } from '../chat'
import { useSideQuestionsStore } from '../sideQuestions'

const { ask, listeners } = vi.hoisted(() => ({
  ask: vi.fn<(request: AgentdRequest) => Promise<unknown>>(),
  listeners: [] as ((event: AgentdEvent) => void)[]
}))

vi.mock('@/api/services/agentd.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/services/agentd.service')>()),
  agentdService: {
    ask,
    send: vi.fn(() => Promise.resolve()),
    onEvent: (listener: (event: AgentdEvent) => void) => {
      listeners.push(listener)
      return () => {}
    },
    onReady: () => () => {},
    waitFor: vi.fn()
  }
}))

const answers = (text: string | null, synthetic = false) => ({
  type: 'control_result',
  tab: 't1',
  response: { response: text, synthetic }
})

const asked = () =>
  ask.mock.calls.flatMap(([request]) => (request.op === 'control' ? [request.request] : []))

describe('useSideQuestionsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    ask.mockReset()
    listeners.length = 0
    const tab = newTab({
      id: 't1',
      title: 'chat',
      profile: null,
      account: 'office',
      cwd: '/work',
      machine: null,
      sessionId: 's1',
      model: null,
      permissionMode: null,
      isFresh: false
    })
    useChatStore().tabs = [{ ...tab, status: 'working' }]
  })

  it('should ask during a turn and leave the chat alone', async () => {
    ask.mockResolvedValue(answers('Port 1460'))
    const store = useSideQuestionsStore()

    await store.ask('t1', 'Which port?')

    expect(asked()).toEqual([{ subtype: 'side_question', question: 'Which port?', history: [] }])
    expect(store.exchangesOf('t1').map((entry) => entry.state)).toEqual([
      { kind: 'answered', answer: 'Port 1460' }
    ])
    expect(store.isOpen('t1')).toBe(true)
    expect(useChatStore().tabs[0]).toMatchObject({ status: 'working', messages: [], pending: [] })
  })

  it('should hold a follow-up until the answer before it is there and send that along', async () => {
    let finishFirst = (_answer: unknown) => {}
    ask.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
    ask.mockResolvedValueOnce(answers('Yes'))
    const store = useSideQuestionsStore()

    const first = store.ask('t1', 'Which port?')
    const second = store.ask('t1', 'Is it free?')
    await vi.waitFor(() => expect(asked()).toHaveLength(1))
    finishFirst(answers('1460'))
    await Promise.all([first, second])

    expect(asked()[1]).toEqual({
      subtype: 'side_question',
      question: 'Is it free?',
      history: [{ question: 'Which port?', response: '1460' }]
    })
  })

  it('should show a failure under the question and answer it on a retry', async () => {
    ask.mockRejectedValueOnce(new Error('not supported'))
    ask.mockResolvedValueOnce(answers('Now'))
    const store = useSideQuestionsStore()

    await store.ask('t1', 'When?')
    const [failed] = store.exchangesOf('t1')
    expect(failed?.state).toEqual({ kind: 'failed', reason: 'not supported' })

    await store.retry('t1', failed!.id)
    expect(store.exchangesOf('t1')[0]?.state).toEqual({ kind: 'answered', answer: 'Now' })
  })

  it("should take Claude Code's own stand-in line for no answer", async () => {
    ask.mockResolvedValue(answers('(No answer available)', true))
    const store = useSideQuestionsStore()

    await store.ask('t1', 'Why?')

    expect(store.exchangesOf('t1')[0]?.state.kind).toBe('failed')
  })

  it('should drop the questions when a chat without a running Claude is cleared', async () => {
    ask.mockResolvedValueOnce(answers('1460'))
    const store = useSideQuestionsStore()
    await store.ask('t1', 'Which port?')
    const chat = useChatStore()
    chat.tabs = chat.tabs.map((tab) => ({ ...tab, status: 'ended' }))
    ask.mockResolvedValueOnce({ type: 'running', id: 1, tabs: [] })

    await chat.clearChat('t1', 's1')

    expect(store.exchangesOf('t1')).toEqual([])
  })

  it('should drop the questions once the chat is cleared', async () => {
    ask.mockResolvedValue(answers('1460'))
    const store = useSideQuestionsStore()
    await store.ask('t1', 'Which port?')

    listeners.forEach((listener) => listener({ type: 'cleared', id: null, tab: 't1' }))

    expect(store.exchangesOf('t1')).toEqual([])
    expect(store.isOpen('t1')).toBe(false)
  })
})
