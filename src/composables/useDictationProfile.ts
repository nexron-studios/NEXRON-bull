import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useProfiles } from '@/composables/useAgentdCatalog'
import { useQuota } from '@/composables/useQuota'
import { useAccountSettingsStore } from '@/stores/accountSettings'
import { loginStateOf } from '@/utils/accountSettings'
import type { ChatTabState } from '@/utils/chatTab'

/**
 * The account a chat dictates with, as its profile folder on this machine. A chat here uses its
 * own. The hidden Claude runs where the microphone is, so a chat on another machine takes this
 * machine's default account, or the first offered one while that is logged out.
 */
export const useDictationProfile = (
  tab: MaybeRefOrGetter<Pick<ChatTabState, 'machine' | 'profile'>>
) => {
  const accountSettings = useAccountSettingsStore()
  const { data } = useProfiles()
  // Only reads the logins the composer's chips already ask for.
  const quota = useQuota(false)

  const isLoggedOut = (dir: string) =>
    quota.profiles.value.some(
      (answer) =>
        answer.machine === null && answer.profile === dir && loginStateOf(answer) === 'logged_out'
    )

  return computed(() => {
    const { machine, profile } = toValue(tab)
    if (machine !== null) {
      const profiles = data.value ?? []
      const candidates = [
        accountSettings.defaultOf(null, profiles),
        ...accountSettings.offeredOf(null, profiles)
      ]
      return candidates.find((entry) => entry && !isLoggedOut(entry.dir))?.dir ?? null
    }
    return profile
  })
}
