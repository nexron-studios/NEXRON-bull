import type { ChatMessage } from '@/types/agentd.type'

// What Claude Code prints after `/model`, which it also writes for a switch in Bull's own picker:
// "Set model to `opus (claude-opus-5-6)`".
const SWITCHED_TO = /^Set model to `?[^`]*?\((claude-[^)\s]+)\)`?$/

/** The model a command's output says the chat runs with from here on; `null` for other output. */
export const switchedModelOf = (output: string): string | null =>
  SWITCHED_TO.exec(output.trim())?.[1] ?? null

const isModelSwitch = (message: ChatMessage | undefined): boolean =>
  message?.blocks.length === 1 &&
  message.blocks[0]?.type === 'command_output' &&
  switchedModelOf(message.blocks[0].text) !== null

const isModelCommand = (message: ChatMessage | undefined): boolean =>
  message?.blocks.length === 1 &&
  message.blocks[0]?.type === 'command' &&
  message.blocks[0].name === '/model'

/**
 * Without the `/model …` line in front of a switch: its marker says the same. Of several switches
 * in a row only the last counts. A refused `/model` keeps its command and its answer.
 */
export const withoutSwitchNoise = (messages: ChatMessage[]): ChatMessage[] =>
  messages.filter((message, index) => {
    const next = messages[index + 1]
    if (isModelCommand(message)) return !isModelSwitch(next)
    if (!isModelSwitch(message)) return true
    return !(isModelCommand(next) && isModelSwitch(messages[index + 2]))
  })
