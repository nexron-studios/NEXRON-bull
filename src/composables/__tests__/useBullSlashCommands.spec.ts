import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import type { AgentdRequest } from '@/types/agentd.type'
import i18n from '@/i18n'
import router from '@/router'
import { useChatStore } from '@/stores/chat'
import { useDraftStore } from '@/stores/drafts'
import { useSlashCommandsStore } from '@/stores/slashCommands'
import { newTab, type TabStatus } from '@/utils/chatTab'
import { useBullSlashCommands } from '../useBullSlashCommands'

const { ask } = vi.hoisted(() => ({
  ask: vi.fn<(request: AgentdRequest) => Promise<unknown>>()
}))

vi.mock('@/api/services/agentd.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/services/agentd.service')>()),
  agentdService: {
    ask,
    send: vi.fn(() => Promise.resolve()),
    onEvent: () => () => {},
    onReady: () => () => {},
    waitFor: vi.fn()
  }
}))

const openTab = (status: TabStatus) => {
  const tab = newTab({
    id: 't1',
    title: 'Calendar',
    profile: null,
    account: 'office',
    cwd: '/work',
    machine: null,
    sessionId: 's1',
    model: 'opus',
    permissionMode: 'default',
    isFresh: false
  })
  useChatStore().tabs = [{ ...tab, status }]
}

const Host = defineComponent({
  setup: () => {
    useBullSlashCommands()
    return () => null
  }
})

const opsAsked = () => ask.mock.calls.map(([request]) => request.op)

describe('useBullSlashCommands', () => {
  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    ask.mockReset()
    mount(Host, { global: { plugins: [pinia, i18n, router] } })
  })

  it('should start the task of /plan only in plan mode', async () => {
    openTab('idle')
    const chat = useChatStore()
    const send = vi.spyOn(chat, 'send').mockImplementation(() => {})

    ask.mockRejectedValueOnce(new Error('mode refused'))
    useSlashCommandsStore().run('t1', 'plan', 'Build the month view')
    await vi.waitFor(() => expect(chat.tabs[0]?.permissionMode).toBe('default'))
    expect(send).not.toHaveBeenCalled()
    await vi.waitFor(() =>
      expect(useDraftStore().draftOf('t1').text).toContain('/plan Build the month view')
    )

    ask.mockResolvedValue({ type: 'configured', id: 1, tab: 't1' })
    useSlashCommandsStore().run('t1', 'plan', 'Build the month view')
    await vi.waitFor(() =>
      expect(send).toHaveBeenCalledWith('t1', 'Build the month view', [], 'afterTurn')
    )
  })

  it('should leave the running turn in its mode and give the task of /plan back', async () => {
    openTab('working')
    useSlashCommandsStore().run('t1', 'plan', 'Build the month view')
    await vi.waitFor(() =>
      expect(useDraftStore().draftOf('t1').text).toContain('/plan Build the month view')
    )
    expect(opsAsked()).not.toContain('configure')
  })

  it("should let the user's own command of the same name run", () => {
    openTab('idle')
    const commands = useSlashCommandsStore()
    commands.byTab = {
      t1: [{ name: 'branch', description: 'Start a branch (project)', argument_hint: '' }]
    }
    expect(commands.run('t1', 'branch', 'fix-login')).toBe(false)
    expect(opsAsked()).not.toContain('branch_session')
  })

  it('should open the copy of /branch in its own tab with the settings of the chat', async () => {
    openTab('idle')
    ask.mockResolvedValue({ type: 'branched', id: 1, session_id: 's2' })

    useSlashCommandsStore().run('t1', 'branch', 'Other way')

    const chat = useChatStore()
    await vi.waitFor(() => expect(chat.tabs).toHaveLength(2))
    expect(ask).toHaveBeenCalledWith(
      { op: 'branch_session', profile: null, session_id: 's1', title: 'Other way' },
      null
    )
    expect(chat.tabs[1]).toMatchObject({ sessionId: 's2', title: 'Other way', model: 'opus' })
    expect(chat.activeId).toBe(chat.tabs[1]?.id)
  })

  it('should not copy a chat in the middle of a turn', async () => {
    openTab('working')
    useSlashCommandsStore().run('t1', 'branch', '')
    await Promise.resolve()
    expect(opsAsked()).not.toContain('branch_session')
  })
})
