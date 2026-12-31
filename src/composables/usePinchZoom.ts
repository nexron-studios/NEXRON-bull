import { computed, nextTick, type Ref } from 'vue'
import { transition, useEventListener, usePreferredReducedMotion } from '@vueuse/core'
import type { Point } from '@/utils/markup'

const MIN_ZOOM = 1
/** Makes the small print of four A4 pages side by side readable on a phone. */
const MAX_ZOOM = 8
/** A pinch let go this close to the fitted size meant the fitted size. */
const SNAP_ZOOM = 1.05
const STEP_ZOOM = 3
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 30
const GLIDE_MS = 200

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

const easeOut = (share: number) => 1 - (1 - share) ** 3

interface PinchZoomOptions {
  /** The scrolling box; one finger moves the enlarged picture by scrolling it. */
  stage: Ref<HTMLElement | null>
  picture: Ref<HTMLElement | null>
  /** 1 is the picture fitted into the stage */
  zoom: Ref<number>
  isEnabled: () => boolean
}

interface Anchor {
  /** A place on the picture, as a share of its width and height */
  share: Point
  /** Where on the screen it belongs */
  at: Point
}

const distanceOf = ([a, b]: [Touch, Touch]) =>
  Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
const middleOf = ([a, b]: [Touch, Touch]): Point => ({
  x: (a.clientX + b.clientX) / 2,
  y: (a.clientY + b.clientY) / 2
})
const pairOf = ({ touches }: TouchEvent): [Touch, Touch] | null => {
  const [first, second] = [touches[0], touches[1]]
  return first && second && touches.length === 2 ? [first, second] : null
}

/**
 * Two fingers enlarge the picture and a double tap goes in and out, always around the place under
 * the fingers. By hand, because the browser's own pinch would enlarge the whole app, bars included.
 */
export const usePinchZoom = ({ stage, picture, zoom, isEnabled }: PinchZoomOptions) => {
  const motion = usePreferredReducedMotion()
  let pinch: { distance: number; zoom: number; share: Point } | null = null
  let hasPinched = false
  /** Counts the glides; a newer one or a pinch ends the one before. */
  let glide = 0
  /** What the last step here set; another value means the preview reset the zoom meanwhile. */
  let written = zoom.value
  let lastTap: { time: number; at: Point } | null = null

  const shareAt = (at: Point): Point => {
    const rect = picture.value?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return { x: 0.5, y: 0.5 }
    return { x: (at.x - rect.left) / rect.width, y: (at.y - rect.top) / rect.height }
  }

  const zoomTo = async (next: number, { share, at }: Anchor) => {
    written = clampZoom(next)
    zoom.value = written
    await nextTick()
    const rect = picture.value?.getBoundingClientRect()
    if (!rect || !stage.value) return
    stage.value.scrollLeft += rect.left + share.x * rect.width - at.x
    stage.value.scrollTop += rect.top + share.y * rect.height - at.y
  }

  const glideTo = (target: number, at: Point) => {
    const anchor = { share: shareAt(at), at }
    const id = ++glide
    if (motion.value === 'reduce') return void zoomTo(target, anchor)
    const anchored = computed({ get: () => zoom.value, set: (next) => void zoomTo(next, anchor) })
    void transition(anchored, zoom.value, target, {
      duration: GLIDE_MS,
      easing: easeOut,
      abort: () => id !== glide || zoom.value !== written
    })
  }
  const toggleAt = (at: Point) => glideTo(zoom.value > MIN_ZOOM ? MIN_ZOOM : STEP_ZOOM, at)

  const pinchFrom = (pair: [Touch, Touch]) => {
    pinch = { distance: distanceOf(pair), zoom: zoom.value, share: shareAt(middleOf(pair)) }
  }
  const startPinch = (event: TouchEvent) => {
    // The first finger of a new gesture ends what the last one was.
    if (event.touches.length === 1) hasPinched = false
    const pair = pairOf(event)
    if (!pair || !isEnabled()) return
    event.preventDefault()
    hasPinched = true
    lastTap = null
    glide++
    pinchFrom(pair)
  }
  const movePinch = (event: TouchEvent) => {
    const pair = pairOf(event)
    if (!pinch || !pair) return
    event.preventDefault()
    const next = (pinch.zoom * distanceOf(pair)) / pinch.distance
    void zoomTo(next, { share: pinch.share, at: middleOf(pair) })
  }
  const endPinch = (event: TouchEvent) => {
    if (!pinch) return
    // Of three fingers another pair may stay, with a distance of its own.
    const pair = pairOf(event)
    if (pair) return pinchFrom(pair)
    if (event.touches.length > 2) return
    pinch = null
    if (zoom.value < SNAP_ZOOM) zoom.value = MIN_ZOOM
  }

  // Not `dblclick`: iOS does not send it for taps.
  const handleTap = (event: MouseEvent) => {
    if (!isEnabled()) return
    const tap = { time: event.timeStamp, at: { x: event.clientX, y: event.clientY } }
    const isDouble =
      !!lastTap &&
      tap.time - lastTap.time < DOUBLE_TAP_MS &&
      Math.hypot(tap.at.x - lastTap.at.x, tap.at.y - lastTap.at.y) < DOUBLE_TAP_PX
    lastTap = isDouble ? null : tap
    if (isDouble) toggleAt(tap.at)
  }

  // Not passive: only then may the page take the gesture from the browser.
  useEventListener(stage, 'touchstart', startPinch, { passive: false })
  useEventListener(stage, 'touchmove', movePinch, { passive: false })
  useEventListener(stage, ['touchend', 'touchcancel'], endPinch)
  useEventListener(picture, 'click', handleTap)

  /** In and out without a gesture, around the middle of what is seen. */
  const toggle = () => {
    const rect = stage.value?.getBoundingClientRect()
    if (rect) toggleAt({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
  }
  const isZoomed = computed(() => zoom.value > MIN_ZOOM)
  /** The finger left over from a pinch must not page to the next picture. */
  const canSwipe = () => !isZoomed.value && !hasPinched

  return { isZoomed, canSwipe, toggle }
}
