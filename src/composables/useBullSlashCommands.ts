import { nextTick } from 'vue'
import { tryOnScopeDispose } from '@vueuse/core'
import { toast } from '@/lib/toast'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useBranchChat } from '@/composables/useBranchChat'
import { copyText } from '@/lib/clipboard'
import { isDesktopApp } from '@/lib/platform'
import { useChatStore } from '@/stores/chat'
import { useChatSettingsStore } from '@/stores/chatSettings'
import { useContextUsageStore } from '@/stores/contextUsage'
import { useDraftStore } from '@/stores/drafts'
import { useDiffReviewStore } from '@/stores/diffReview'
import { useRemoteControlStore } from '@/stores/remoteControl'
import { useRewindStore } from '@/stores/rewind'
import { useSessionActionsStore } from '@/stores/sessionActions'
import { useSideQuestionsStore } from '@/stores/sideQuestions'
import { useSlashCommandsStore } from '@/stores/slashCommands'
import { prependLine } from '@/utils/attachments'
import { isBusyStatus } from '@/utils/chatTab'
import { answerTextOf, chatMarkdownOf } from '@/utils/chatExport'
import { targetOfTab } from '@/utils/sessionActions'
import type { SettingsSection } from '@/utils/settings'

/**
 * The slash commands Bull runs itself instead of handing them to Claude: `/clear` asks like the
 * chat menu does, `/export` copies the chat as Markdown (headless Claude Code has no `/export`),
 * `/model`, `/rewind` and `/context` open the picker and dialogs their buttons open. Commands the
 * terminal has and headless Claude Code refuses ("isn't available in this environment") run here
 * when Bull can do the same: `/btw`, `/copy`, `/diff`, `/plan`, `/branch`, `/resume`,
 * `/remote-control`, `/login` and `/theme`.
 */
export const useBullSlashCommands = () => {
  const { t } = useI18n()
  const chat = useChatStore()
  const actions = useSessionActionsStore()
  const commands = useSlashCommandsStore()
  const chatSettings = useChatSettingsStore()
  const rewind = useRewindStore()
  const contextUsage = useContextUsageStore()
  const review = useDiffReviewStore()
  const drafts = useDraftStore()
  const remote = useRemoteControlStore()
  const sideQuestions = useSideQuestionsStore()
  const branchChat = useBranchChat()
  const router = useRouter()

  const tabOf = (tabId: string) => chat.tabs.find((tab) => tab.id === tabId)

  const clear = (tabId: string) => {
    const tab = tabOf(tabId)
    if (!tab) return false
    actions.act('clear', targetOfTab(tab))
  }

  const exportChat = (tabId: string) => {
    const tab = tabOf(tabId)
    if (!tab) return false
    const labels = {
      user: t('prompt_input.export_user'),
      claude: t('prompt_input.export_claude'),
      image: t('prompt_input.export_image')
    }
    const markdown = chatMarkdownOf(tab.messages, labels)
    if (!markdown) return void toast(t('prompt_input.export_empty'))
    void copyText(markdown)
  }

  const copyAnswer = async (tabId: string, args: string) => {
    // Anything but a number copies the last answer, as in the terminal.
    const nth = Math.max(1, Number.parseInt(args, 10) || 1)
    const messagesNow = () => tabOf(tabId)?.messages ?? []
    let text = answerTextOf(messagesNow(), nth)
    const isFromHistory = !text
    // The answer may stand in the older part of the chat, which is not loaded yet.
    while (!text && tabOf(tabId)?.hasMore) {
      const before = messagesNow().length
      await chat.loadHistory(tabId)
      if (messagesNow().length === before) return
      text = answerTextOf(messagesNow(), nth)
    }
    if (text && isFromHistory && !isDesktopApp()) {
      // Safari copies only within a tap, and that one is over once the history has loaded.
      const found = text
      const action = { label: t('chat.copy'), onClick: () => void copyText(found) }
      return void toast(t('prompt_input.copy_ready'), { action })
    }
    if (text) return void copyText(text)
    toast(t(nth > 1 ? 'prompt_input.copy_missing' : 'prompt_input.export_empty'))
  }

  /** What was typed goes back into the composer, which emptied itself for the command. */
  const giveBack = async (tabId: string, text: string) => {
    await nextTick()
    const draft = drafts.draftOf(tabId)
    draft.text = prependLine(draft.text, text)
  }

  const plan = async (tabId: string, task: string) => {
    const tab = tabOf(tabId)
    if (!tab) return
    // The mode holds from Claude's next step on: it would stop the work the task waits for.
    if (task && isBusyStatus(tab.status)) {
      toast(t('prompt_input.plan_busy'))
      return giveBack(tabId, `/plan ${task}`)
    }
    await chatSettings.setMode(tabId, 'plan')
    if (!task) return
    // Claude refused the mode: the task must not run outside of it.
    if (tabOf(tabId)?.permissionMode !== 'plan') return giveBack(tabId, `/plan ${task}`)
    chat.send(tabId, task, [], 'afterTurn')
  }

  const toggleRemote = (tabId: string) =>
    remote.toggle(tabId).catch((error: unknown) => {
      toast.error(t('remote_control.failed'), {
        description: error instanceof Error ? error.message : String(error)
      })
    })

  const openSettings = (section: SettingsSection) =>
    router.push({ name: 'settings', params: { section } })

  const unregister = [
    commands.register('btw', (tabId, question) => {
      if (question) void sideQuestions.ask(tabId, question)
      else sideQuestions.openField(tabId)
    }),
    commands.register('copy', (tabId, args) => void copyAnswer(tabId, args)),
    commands.register('diff', (tabId) => review.open(tabId)),
    commands.register('plan', (tabId, task) => void plan(tabId, task)),
    commands.register('branch', (tabId, name) => void branchChat(tabId, name)),
    commands.register('resume', () => void router.push({ name: 'overview' })),
    commands.register('remote-control', (tabId) => void toggleRemote(tabId)),
    commands.register('login', () => void openSettings('accounts')),
    commands.register('theme', () => void openSettings('appearance')),
    commands.register('clear', clear),
    commands.register('export', exportChat),
    commands.register('model', chatSettings.openModelPicker),
    commands.register('rewind', (tabId) => rewind.openRewind(tabId)),
    commands.register('context', contextUsage.openContext)
  ]
  tryOnScopeDispose(() => unregister.forEach((release) => release()))
}
