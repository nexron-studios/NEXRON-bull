import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { recentKey } from '../useAgentdCatalog'
import { useMachineWake } from '../useMachineWake'
import i18n from '@/i18n'

const { sendWake } = vi.hoisted(() => ({ sendWake: vi.fn() }))

vi.mock('@/api/services/bridge.service', () => ({
  bridgeService: { state: { wakeable: ['pc', 'other-pc'] }, wake: sendWake }
}))

const mountWake = (machine: string) => {
  const queryClient = new QueryClient()
  const refetch = vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue()
  const wrapper = mount(
    defineComponent({ setup: () => useMachineWake(machine), template: '<p>{{ hint }}</p>' }),
    { global: { plugins: [i18n, [VueQueryPlugin, { queryClient }]] } }
  )
  return { wrapper, queryClient, refetch }
}

describe('useMachineWake', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sendWake.mockReset().mockResolvedValue(undefined)
  })
  afterEach(() => vi.useRealTimers())

  it('should offer it only for a machine the bridge can wake', () => {
    expect(mountWake('pc').wrapper.vm.canWake).toBe(true)
    expect(mountWake('macbook').wrapper.vm.canWake).toBe(false)
  })

  it('should ask the machine until it answers', async () => {
    const { wrapper, queryClient, refetch } = mountWake('pc')
    await wrapper.vm.wake()
    expect(sendWake).toHaveBeenCalledWith('pc')
    expect(wrapper.vm.isWaking).toBe(true)

    await vi.advanceTimersByTimeAsync(5_000)
    expect(refetch).toHaveBeenCalledTimes(1)

    queryClient.setQueryData(recentKey('pc'), [])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(wrapper.vm.isWaking).toBe(false)
    expect(refetch).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('should give up after a while and allow another try', async () => {
    const { wrapper } = mountWake('other-pc')
    await wrapper.vm.wake()
    await vi.advanceTimersByTimeAsync(100_000)

    expect(wrapper.vm.isWaking).toBe(false)
    expect(wrapper.text()).toContain('It does not answer')

    sendWake.mockRejectedValue(new Error('no network'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await wrapper.vm.wake()
    expect(wrapper.text()).toContain('The signal did not go out')
    wrapper.unmount()
  })
})
