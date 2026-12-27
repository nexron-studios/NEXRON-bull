import { promiseTimeout } from '@vueuse/core'
import i18n from '@/i18n'
import { useChatStore } from '@/stores/chat'

/** How long something that needs a running Claude waits for an ended tab's to start. */
const START_TIMEOUT_MS = 60 * 1000

/**
 * `ensureStarted` that gives up: a connection lost during the start leaves it waiting for an event
 * that may never come.
 */
export const startedWithin = (tabId: string) =>
  Promise.race([
    useChatStore().ensureStarted(tabId),
    promiseTimeout(START_TIMEOUT_MS).then(() => {
      throw new Error(i18n.global.t('remote_control.start_timeout'))
    })
  ])
