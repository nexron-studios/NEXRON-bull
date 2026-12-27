import { ref } from 'vue'
import { defineStore } from 'pinia'
import { agentdService } from '@/api/services/agentd.service'
import i18n from '@/i18n'
import { startedWithin } from '@/lib/startedWithin'
import { useChatStore } from '@/stores/chat'
import { sideAnswerOf, sideHistoryOf, type SideExchange } from '@/utils/sideQuestions'

/** agentd waits five minutes for a side question; this only covers a connection that drops. */
const ANSWER_TIMEOUT_MS = 310_000

/**
 * `/btw` per tab, as in Claude Code's terminal: Claude answers from what the chat holds, without
 * tools, even while a turn runs, and neither question nor answer enters the conversation. Headless
 * Claude Code has no `/btw`, only the control request `side_question` behind it. In memory only.
 */
export const useSideQuestionsStore = defineStore('sideQuestions', () => {
  const byTab = ref<Record<string, SideExchange[]>>({})
  /** The tabs whose card is on screen; closing it keeps the questions */
  const openTabs = ref<ReadonlySet<string>>(new Set())
  /** The tab whose card was opened without a question: its field takes the focus */
  const focusTabId = ref<string | null>(null)
  // One after another: a follow-up needs the answer before it.
  const lastAsked = new Map<string, Promise<void>>()

  const exchangesOf = (tabId: string): SideExchange[] => byTab.value[tabId] ?? []
  const isOpen = (tabId: string) => openTabs.value.has(tabId)

  const setState = (tabId: string, id: string, state: SideExchange['state']) => {
    byTab.value = {
      ...byTab.value,
      [tabId]: exchangesOf(tabId).map((entry) => (entry.id === id ? { ...entry, state } : entry))
    }
  }

  const answer = async (tabId: string, id: string) => {
    const exchange = exchangesOf(tabId).find((entry) => entry.id === id)
    // The chat was cleared or closed while the question waited its turn.
    if (!exchange) return
    const chat = useChatStore()
    try {
      await startedWithin(tabId)
      const response = await chat.askClaude(
        tabId,
        {
          subtype: 'side_question',
          question: exchange.question,
          history: sideHistoryOf(exchangesOf(tabId), id)
        },
        ANSWER_TIMEOUT_MS
      )
      const text = sideAnswerOf(response)
      if (text === null) throw new Error(i18n.global.t('side_question.no_answer'))
      setState(tabId, id, { kind: 'answered', answer: text })
    } catch (error) {
      // Shown under the question itself; no toast on top.
      const reason = error instanceof Error ? error.message : String(error)
      setState(tabId, id, { kind: 'failed', reason })
    }
  }

  const enqueue = (tabId: string, id: string) => {
    const before = lastAsked.get(tabId) ?? Promise.resolve()
    const asked = before.then(() => answer(tabId, id))
    lastAsked.set(tabId, asked)
    return asked
  }

  const open = (tabId: string) => {
    openTabs.value = new Set(openTabs.value).add(tabId)
  }

  const close = (tabId: string) => {
    openTabs.value = new Set([...openTabs.value].filter((id) => id !== tabId))
  }

  /** `/btw` without a question: the card with its field, and the questions asked before. */
  const openField = (tabId: string) => {
    open(tabId)
    focusTabId.value = tabId
  }

  const ask = (tabId: string, question: string) => {
    const exchange: SideExchange = {
      id: crypto.randomUUID(),
      question,
      state: { kind: 'asking' }
    }
    byTab.value = { ...byTab.value, [tabId]: [...exchangesOf(tabId), exchange] }
    open(tabId)
    return enqueue(tabId, exchange.id)
  }

  const retry = (tabId: string, id: string) => {
    setState(tabId, id, { kind: 'asking' })
    return enqueue(tabId, id)
  }

  /** The chat they were about is gone: the tab closed, or `/clear` emptied it. */
  const forget = (tabId: string) => {
    const { [tabId]: _forgotten, ...rest } = byTab.value
    byTab.value = rest
    lastAsked.delete(tabId)
    close(tabId)
  }

  agentdService.onEvent((event) => {
    if (event.type === 'cleared') forget(event.tab)
  })

  return { focusTabId, exchangesOf, isOpen, openField, close, ask, retry, forget }
})
