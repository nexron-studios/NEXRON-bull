import { useI18n } from 'vue-i18n'
import { agentdService } from '@/api/services/agentd.service'
import { useChatNavigation } from '@/composables/useChatNavigation'
import { reportAgentdFailure } from '@/lib/error'
import { toast } from '@/lib/toast'
import { useChatStore } from '@/stores/chat'
import { useRememberedSettingsStore } from '@/stores/rememberedSettings'
import { isBusyStatus } from '@/utils/chatTab'
import { canDelete, targetOfTab } from '@/utils/sessionActions'

/**
 * `/branch`: a copy of the chat in a tab of its own, to try another way from here while the
 * original stays as it is. The copy keeps mode, model and effort.
 */
export const useBranchChat = () => {
  const { t } = useI18n()
  const chat = useChatStore()
  const remembered = useRememberedSettingsStore()
  const { resumeChat } = useChatNavigation()

  return async (tabId: string, name: string) => {
    const tab = chat.tabs.find((open) => open.id === tabId)
    if (!tab) return
    // Mid-turn the copy would end in half an answer.
    if (isBusyStatus(tab.status)) return void toast(t('prompt_input.branch_busy'))
    // Like deleting, copying needs a transcript.
    if (!tab.sessionId || !canDelete(targetOfTab(tab)))
      return void toast(t('prompt_input.branch_empty'))
    const { profile, account, cwd, machine } = tab
    const title = name || t('prompt_input.branch_title', { title: tab.title })
    try {
      const { session_id } = await agentdService.ask<'branched'>(
        { op: 'branch_session', profile, session_id: tab.sessionId, title },
        machine
      )
      remembered.remember(session_id, tab)
      resumeChat({ session_id, profile, account, cwd, title }, machine)
      toast(t('prompt_input.branch_done'))
    } catch (error) {
      reportAgentdFailure(error, 'branch_session', machine)
    }
  }
}
