import { tryOnScopeDispose } from '@vueuse/core'
import { toast } from '@/lib/toast'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useBranchChat } from '@/composables/useBranchChat'
import { copyText } from '@/lib/clipboard'
import { useChatStore } from '@/stores/chat'
import { useChatSettingsStore } from '@/stores/chatSettings'
import { useContextUsageStore } from '@/stores/contextUsage'
import { useDiffReviewStore } from '@/stores/diffReview'
import { useRemoteControlStore } from '@/stores/remoteControl'
import { useRewindStore } from '@/stores/rewind'
import { useSessionActionsStore } from '@/stores/sessionActions'
import { useSideQuestionsStore } from '@/stores/sideQuestions'
import { useSlashCommandsStore } from '@/stores/slashCommands'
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

  const copyAnswer = (tabId: string, args: string) => {
    const messages = tabOf(tabId)?.messages ?? []
    if (!answerTextOf(messages)) return void toast(t('prompt_input.export_empty'))
    // Anything but a number copies the last answer, as in the terminal.
    const text = answerTextOf(messages, Math.max(1, Number.parseInt(args, 10) || 1))
    if (!text) return void toast(t('prompt_input.copy_missing'))
    void copyText(text)
  }

  const plan = async (tabId: string, task: string) => {
    await chatSettings.setMode(tabId, 'plan')
    // Claude refused the mode: the task must not run outside of it.
    if (task && tabOf(tabId)?.permissionMode === 'plan') chat.send(tabId, task, [], 'afterTurn')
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
    commands.register('copy', copyAnswer),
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
