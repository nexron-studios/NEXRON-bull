/** One `/btw` question and what became of it. */
export interface SideExchange {
  id: string
  question: string
  state:
    { kind: 'asking' } | { kind: 'answered'; answer: string } | { kind: 'failed'; reason: string }
}

/** Claude Code's own limit: how many earlier exchanges a new question brings along. */
const MAX_HISTORY = 20

/** The answered exchanges before `id`, as `side_question` takes them. */
export const sideHistoryOf = (exchanges: readonly SideExchange[], id: string) =>
  exchanges
    .slice(
      0,
      exchanges.findIndex((exchange) => exchange.id === id)
    )
    .flatMap(({ question, state }) =>
      state.kind === 'answered' ? [{ question, response: state.answer }] : []
    )
    .slice(-MAX_HISTORY)

/**
 * Claude's answer to `side_question`; `null` when there is none. `synthetic` marks a line Claude
 * Code wrote itself because the model gave no answer.
 */
export const sideAnswerOf = (response: unknown): string | null => {
  if (typeof response !== 'object' || response === null || !('response' in response)) return null
  if ('synthetic' in response && response.synthetic === true) return null
  return typeof response.response === 'string' && response.response.trim()
    ? response.response
    : null
}
