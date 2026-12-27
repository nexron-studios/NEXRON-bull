import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAccountSettingsStore } from '@/stores/accountSettings'
import type { ProfileProps, QuotaProblem } from '@/types/agentd.type'
import { useDictationProfile } from '../useDictationProfile'

const DEFAULT = 'C:/home/.claude'
const WORK = 'C:/home/.claude-work'

const { answers, listed } = vi.hoisted(() => ({
  listed: { value: undefined as ProfileProps[] | undefined },
  answers: {
    value: [] as { machine: string | null; profile: string; problem: QuotaProblem | null }[]
  }
}))
vi.mock('@/composables/useAgentdCatalog', () => ({
  useProfiles: () => ({ data: listed })
}))
vi.mock('@/composables/useQuota', () => ({ useQuota: () => ({ profiles: answers }) }))

describe('useDictationProfile', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAccountSettingsStore().setDefault(null, DEFAULT)
    answers.value = []
    listed.value = [
      { label: 'default', dir: DEFAULT, email: 'a@example.com' },
      { label: 'work', dir: WORK, email: 'b@example.com' }
    ]
  })

  it('should stay on the chosen default while the accounts load or all are logged out', () => {
    const settings = useAccountSettingsStore()
    settings.setDefault(null, WORK)
    settings.setOffered(null, DEFAULT, false)
    answers.value = [{ machine: null, profile: WORK, problem: 'logged_out' }]
    expect(useDictationProfile({ machine: 'server', profile: null }).value).toBe(WORK)

    listed.value = undefined
    expect(useDictationProfile({ machine: 'server', profile: null }).value).toBe(WORK)
  })

  it('should dictate with the account of a chat on this machine', () => {
    expect(useDictationProfile({ machine: null, profile: WORK }).value).toBe(WORK)
    expect(useDictationProfile({ machine: null, profile: null }).value).toBeNull()
  })

  it('should take the default account here for a chat on another machine', () => {
    expect(useDictationProfile({ machine: 'server', profile: '/srv/.claude-x' }).value).toBe(
      DEFAULT
    )
  })

  it('should skip an account that is logged out here, not one logged out elsewhere', () => {
    answers.value = [
      { machine: 'server', profile: WORK, problem: 'no_login' },
      { machine: null, profile: DEFAULT, problem: 'no_login' }
    ]

    expect(useDictationProfile({ machine: 'server', profile: null }).value).toBe(WORK)
  })
})
