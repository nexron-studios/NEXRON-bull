import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { useIntervalFn } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import type { Machine } from '@/api/agentdErrors'
import { bridgeService } from '@/api/services/bridge.service'
import { recentKey } from '@/composables/useAgentdCatalog'

/** Out of standby, back in the network and Tailscale up again; past that it will not come. */
const WAKE_TIMEOUT_MS = 90_000
const ASK_EVERY_MS = 5_000

type WakeState = 'waking' | 'no_answer' | 'failed'

/** Shared: the list is built anew per machine and must still know that one is being woken. */
const states = ref(new Map<string, { state: WakeState; since: number }>())

/** Wakes a machine in standby through the bridge, and asks for its list until it answers. */
export const useMachineWake = (machine: MaybeRefOrGetter<Machine>) => {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const name = computed(() => toValue(machine))
  /** Only the bridge can send the signal, and only to machines it was given an address for. */
  const canWake = computed(
    () => name.value !== null && bridgeService.state.wakeable.includes(name.value)
  )
  const state = computed(() =>
    canWake.value && name.value !== null ? states.value.get(name.value)?.state : undefined
  )
  const isWaking = computed(() => state.value === 'waking')
  const hint = computed(() => t(`sidebar.wake.hint.${state.value ?? 'asleep'}`))

  const wake = async () => {
    const target = name.value
    if (target === null || isWaking.value) return
    states.value.set(target, { state: 'waking', since: Date.now() })
    try {
      await bridgeService.wake(target)
    } catch (error) {
      console.warn('machine.wake_failed', { machine: target, error })
      states.value.set(target, { state: 'failed', since: Date.now() })
    }
  }

  useIntervalFn(() => {
    const target = name.value
    const known = target === null ? undefined : states.value.get(target)
    if (target === null || !known) return
    const key = recentKey(target)
    if ((queryClient.getQueryState(key)?.dataUpdatedAt ?? 0) > known.since) {
      states.value.delete(target)
      return
    }
    if (known.state !== 'waking') return
    if (Date.now() - known.since > WAKE_TIMEOUT_MS) {
      states.value.set(target, { ...known, state: 'no_answer' })
      return
    }
    // Not cancelling: ssh to a machine still waking up takes longer than the pause.
    void queryClient.refetchQueries({ queryKey: key }, { cancelRefetch: false })
  }, ASK_EVERY_MS)

  return { canWake, isWaking, hint, wake }
}
