import { describe, expect, it } from 'vitest'
import { switchedModelOf, withoutSwitchNoise } from '../modelSwitch'
import type { Block, ChatMessage } from '@/types/agentd.type'

const line = (uuid: string, block: Block): ChatMessage => ({
  uuid,
  role: 'user',
  at: null,
  blocks: [block]
})
const command = (uuid: string, args: string) =>
  line(uuid, { type: 'command', name: '/model', args })
const output = (uuid: string, text: string) => line(uuid, { type: 'command_output', text })
const uuidsOf = (messages: ChatMessage[]) => withoutSwitchNoise(messages).map(({ uuid }) => uuid)

const OPUS = 'Set model to `opus (claude-opus-5-6)`'

describe('switchedModelOf', () => {
  it('should read the full model name', () => {
    expect(switchedModelOf(OPUS)).toBe('claude-opus-5-6')
    expect(switchedModelOf('Set model to opus (claude-opus-5-6[1m])')).toBe('claude-opus-5-6[1m]')
  })

  it('should leave other output alone', () => {
    expect(switchedModelOf("Model 'opsu' not found")).toBe(null)
    expect(switchedModelOf(`${OPUS}\nand more`)).toBe(null)
  })
})

describe('withoutSwitchNoise', () => {
  it('should keep only the last of several switches in a row', () => {
    const prompt = line('p1', { type: 'text', text: 'Go on' })
    const switches = [command('c1', 'fable'), output('o1', OPUS), command('c2', 'opus')]
    expect(uuidsOf([...switches, output('o2', OPUS), prompt])).toEqual(['o2', 'p1'])
  })

  it('should keep a refused /model with its answer', () => {
    expect(uuidsOf([command('c1', 'opsu'), output('o1', 'Not found')])).toEqual(['c1', 'o1'])
  })
})
