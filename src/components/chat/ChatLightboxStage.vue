<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight, Copy, Download, ZoomIn, ZoomOut } from '@lucide/vue'
import { useElementSize, useSwipe } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import NchIconButton from '@/components/common/NchIconButton.vue'
import ChatMarkupCanvas from '@/components/chat/ChatMarkupCanvas.vue'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { usePinchZoom } from '@/composables/usePinchZoom'
import type { LightboxImage } from '@/utils/attachments'
import { fitSize, naturalSizeOf, type Size } from '@/utils/markup'

// The image in the middle of the preview, fitted and zoomed, with the drawing layer on top while
// marking. Desktop pages with arrows on the image, while marking too; phones by swiping it, which
// drawing with a finger would trigger, so not while marking. There two fingers, a double tap or the
// button enlarge it, and one finger then moves it instead of paging.
// Right click opens Bull's own menu: the webview's would copy the drawing layer, which is
// transparent and pastes as a blank picture. The phone keeps its own long press, which the
// menu's trigger turns off even when disabled, hence the touch callout on the image.
const { image, natural, isMarking, canPage, isPhone } = defineProps<{
  image: LightboxImage
  natural: Size | null
  isMarking: boolean
  canPage: boolean
  isPhone: boolean
}>()
const emit = defineEmits<{
  step: [delta: number]
  load: [size: Size]
  copy: []
  download: []
}>()

const zoom = defineModel<number>('zoom', { required: true })

const stage = ref<HTMLElement | null>(null)
const picture = ref<HTMLElement | null>(null)
const isMenuOpen = ref(false)

const { t } = useI18n()
const box = useElementSize(stage)

const shown = computed(() => {
  if (!natural) return null
  const fitted = fitSize(natural, { width: box.width.value, height: box.height.value })
  return { width: fitted.width * zoom.value, height: fitted.height * zoom.value }
})

const { isZoomed, canSwipe, toggle } = usePinchZoom({
  stage,
  picture,
  zoom,
  isEnabled: () => isPhone && !isMarking
})

useSwipe(stage, {
  onSwipeEnd: (_event, direction) => {
    if (!canPage || isMarking || !canSwipe()) return
    if (direction === 'left') emit('step', 1)
    else if (direction === 'right') emit('step', -1)
  }
})

// Focus the image, not the first button: a focused icon button opens its tooltip right away.
const focus = () => stage.value?.focus()

defineExpose({ focus })
</script>

<template>
  <div class="relative min-h-0 flex-1">
    <div
      ref="stage"
      data-backdrop
      tabindex="-1"
      class="absolute inset-0 flex overflow-auto outline-none"
      :class="[
        isPhone ? 'scrollbar-none px-4' : 'p-1',
        isPhone && !isMarking && (isZoomed ? 'touch-pan-x touch-pan-y' : 'touch-pan-y')
      ]"
    >
      <ContextMenu v-model:open="isMenuOpen">
        <ContextMenuTrigger as-child :disabled="isPhone">
          <div
            ref="picture"
            class="relative m-auto shrink-0 overflow-hidden"
            :class="[
              isPhone ? 'rounded-xl' : 'rounded-lg border border-border shadow-2xl',
              // The click that closes the menu must not draw.
              { '[&>canvas]:pointer-events-none': isMenuOpen }
            ]"
            :style="shown ? { width: `${shown.width}px`, height: `${shown.height}px` } : undefined"
          >
            <img
              :key="image.src"
              :src="image.src"
              :alt="image.name"
              draggable="false"
              class="block size-full object-contain select-none"
              :class="{ '[-webkit-touch-callout:default]': isPhone }"
              @load="emit('load', naturalSizeOf($event))"
            />
            <ChatMarkupCanvas v-if="isMarking && natural" :key="image.src" :natural />
          </div>
        </ContextMenuTrigger>
        <!-- Its keys stop here: the preview listens on the window for Esc and the arrows. -->
        <ContextMenuContent
          class="w-auto min-w-48"
          @keydown.stop
          @keydown.esc.prevent="isMenuOpen = false"
        >
          <ContextMenuItem @select="emit('copy')">
            <Copy aria-hidden="true" />
            {{ t('images.copy') }}
          </ContextMenuItem>
          <ContextMenuItem @select="emit('download')">
            <Download aria-hidden="true" />
            {{ t('images.download') }}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </div>
    <NchIconButton
      v-if="isPhone && !isMarking"
      :label="t(isZoomed ? 'images.zoom_out' : 'images.zoom_in')"
      variant="secondary"
      size="icon"
      class="absolute right-4 bottom-2 size-11 rounded-full shadow-md"
      @click="toggle"
    >
      <ZoomOut v-if="isZoomed" class="size-5" aria-hidden="true" />
      <ZoomIn v-else class="size-5" aria-hidden="true" />
    </NchIconButton>
    <template v-if="canPage && !isPhone">
      <NchIconButton
        :label="t('chat.previous_image')"
        variant="secondary"
        size="icon"
        class="absolute top-1/2 left-2 size-10 -translate-y-1/2 rounded-full shadow-md"
        @click="emit('step', -1)"
      >
        <ChevronLeft class="size-5" aria-hidden="true" />
      </NchIconButton>
      <NchIconButton
        :label="t('chat.next_image')"
        variant="secondary"
        size="icon"
        class="absolute top-1/2 right-2 size-10 -translate-y-1/2 rounded-full shadow-md"
        @click="emit('step', 1)"
      >
        <ChevronRight class="size-5" aria-hidden="true" />
      </NchIconButton>
    </template>
  </div>
</template>
