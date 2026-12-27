import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useProfiles } from '@/composables/useAgentdCatalog'
import { useQuota } from '@/composables/useQuota'
import { useAccountSettingsStore } from '@/stores/accountSettings'
import { loginStateOf, machineKeyOf } from '@/utils/accountSettings'
import type { ChatTabState } from '@/utils/chatTab'

/**
 * The account a chat dictates with, as its profile folder on this machine. A chat here uses its
 * own. The hidden Claude runs where the microphone is, so a chat on another machine takes this
 * machine's default account, or the first offered one while that is logged out. With none logged
 * in it stays the default, never an account switched off in the settings.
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

  const localProfile = computed(() => {
    const profiles = data.value ?? []
    const preferred = accountSettings.defaultOf(null, profiles)
    const candidates = [preferred, ...accountSettings.offeredOf(null, profiles)]
    const usable = candidates.find((entry) => entry && !isLoggedOut(entry.dir)) ?? preferred
    // Until agentd listed the profiles, only the chosen default is known.
    return usable?.dir ?? accountSettings.settings.defaults[machineKeyOf(null)] ?? null
  })

  return computed(() => {
    const { machine, profile } = toValue(tab)
    return machine === null ? profile : localProfile.value
  })
}
