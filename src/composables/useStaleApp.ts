import { ref } from 'vue'
import { useEventListener } from '@vueuse/core'

/** The hashed entry script names the build; Vite's dev page has none under /assets/. */
const buildOf = (page: Document): string | null =>
  page.querySelector('script[type="module"][src^="/assets/"]')?.getAttribute('src') ?? null

const servedBuild = async (): Promise<string | null> => {
  const response = await fetch('/', { cache: 'no-store' })
  if (!response.ok) return null
  return buildOf(new DOMParser().parseFromString(await response.text(), 'text/html'))
}

/** In the middle of a deploy the page can name a file that is not there yet; Caddy sends HTML. */
const isDeployed = async (build: string): Promise<boolean> => {
  const response = await fetch(build, { cache: 'no-store' })
  return response.ok && !response.headers.get('Content-Type')?.includes('text/html')
}

/**
 * Whether the server has another build than the one running here. An app on the home screen is
 * only resumed, never loaded again, and on a slow line the service worker opens the build it kept,
 * so a phone stayed on an old Bull for days. Only told, never reloaded by itself: a lot of what is
 * typed or planned lives in memory.
 */
export const useStaleApp = () => {
  const isStale = ref(false)
  const running = buildOf(document)
  if (!running) return { isStale }

  const check = async () => {
    try {
      const served = await servedBuild()
      if (served) isStale.value = served !== running && (await isDeployed(served))
    } catch (error) {
      // Away from the server there is nothing newer to load; the next return asks again.
      console.warn('stale_app.check_failed', String(error))
    }
  }

  void check()
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
  })
  return { isStale }
}
