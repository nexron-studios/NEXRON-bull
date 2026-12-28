import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import SessionGroupList from '../SessionGroupList.vue'
import i18n from '@/i18n'
import { newTab } from '@/utils/chatTab'
import type { SessionRow } from '@/utils/sessionList'

vi.mock('@/api/services/agentd.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/services/agentd.service')>()),
  agentdService: {
    send: vi.fn(),
    ask: vi.fn(),
    waitFor: vi.fn(),
    onEvent: () => () => {},
    onReady: () => () => {}
  }
}))

// jsdom has no Web Animations; the list's entrance asks every row for its running animations.
Element.prototype.getAnimations ??= () => []

const runningRow = (key: string): SessionRow => ({
  key,
  tab: {
    ...newTab({
      id: key,
      title: key,
      profile: null,
      account: 'work',
      cwd: 'C:\\work\\app',
      machine: null,
      sessionId: null,
      model: null,
      permissionMode: null,
      isFresh: false
    }),
    status: 'working'
  },
  title: key,
  folder: 'app',
  account: 'work',
  status: 'working',
  group: 'running',
  since: null
})

const mountList = (rows: SessionRow[], props: Record<string, unknown> = {}) =>
  mount(SessionGroupList, {
    props: {
      groups: [{ group: 'running', rows }],
      query: '',
      activeId: null,
      now: 0,
      hasRows: true,
      isPending: false,
      isError: false,
      machine: null,
      machineLabel: 'Dieser PC',
      ...props
    },
    global: {
      plugins: [i18n, createPinia(), [VueQueryPlugin, { queryClient: new QueryClient() }]],
      stubs: { SessionRow: true, SessionGroupHeader: true }
    }
  })

describe('SessionGroupList', () => {
  it('should name the other machine that waits and switch to it', async () => {
    const wrapper = mountList([runningRow('r1')], {
      groups: [
        { group: 'needs', rows: [] },
        { group: 'running', rows: [runningRow('r1')] }
      ],
      waitingElsewhere: [
        { key: 'studio-pc', label: 'studio-pc', state: 'needs', isUnreachable: false }
      ]
    })

    expect(wrapper.text()).toContain('Nothing here is waiting for you')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'studio-pc needs you')
      ?.trigger('click')

    expect(wrapper.emitted('showMachine')).toEqual([['studio-pc']])
  })

  it('should show the shortcut as a key inside the hint of an empty list', () => {
    const wrapper = mountList([], { groups: [], hasRows: false })

    const key = wrapper.get('[data-slot="empty-description"] kbd')
    expect(key.text()).toBe('Ctrl T')
    expect(key.attributes('aria-hidden')).toBe('false')
    expect(wrapper.text()).toContain('Press Ctrl T to start one.')
  })

  it('should show the shortcut as a key when no session is running', () => {
    const wrapper = mountList([])

    expect(wrapper.get('[data-switch-part="empty-running"] kbd').text()).toBe('Ctrl T')
    expect(wrapper.text()).toContain('Press Ctrl T to start a new session.')
  })

  it('should say that a machine is out of reach above the chats it last knew', () => {
    const wrapper = mountList([runningRow('r1')], {
      isError: true,
      isUnreachable: true,
      machineLabel: 'studio-pc'
    })

    expect(wrapper.get('[role="status"]').text()).toContain('studio-pc unreachable')
  })

  it('should not call a machine out of reach when only its list failed', () => {
    const wrapper = mountList([], {
      groups: [],
      hasRows: false,
      isError: true,
      machineLabel: 'studio-pc'
    })

    expect(wrapper.text()).toContain('List from studio-pc not loaded')
    expect(wrapper.text()).not.toContain('unreachable')
  })
})
