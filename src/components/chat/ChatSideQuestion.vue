<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { ArrowUp, Copy, MessageCircleDashed, RotateCcw, X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import NchIconButton from '@/components/common/NchIconButton.vue'
import NchScrollEdge from '@/components/common/NchScrollEdge.vue'
import NchShimmerText from '@/components/common/NchShimmerText.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import ChatMarkdown from '@/components/chat/ChatMarkdown.vue'
import { useScrollEdges } from '@/composables/useScrollEdges'
import { copyText } from '@/lib/clipboard'
import { useSideQuestionsStore } from '@/stores/sideQuestions'

// `/btw`: questions on the side, above the composer. A card and no dialog, so the chat behind it
// stays in view and the composer usable while Claude works on.
const { tabId } = defineProps<{ tabId: string }>()
/** Closed by the user; the composer takes the focus back */
const emit = defineEmits<{ close: [] }>()

const draft = ref('')
const list = useTemplateRef<HTMLElement>('list')
const field = useTemplateRef<InstanceType<typeof Input>>('field')

const { t } = useI18n()
const store = useSideQuestionsStore()
const { hasMoreAbove, hasMoreBelow } = useScrollEdges(list)

const isOpen = computed(() => store.isOpen(tabId))
const exchanges = computed(() => store.exchangesOf(tabId))
const placeholder = computed(() =>
  t(exchanges.value.length ? 'side_question.placeholder_more' : 'side_question.placeholder')
)

const submit = () => {
  const question = draft.value.trim()
  if (!question) return
  draft.value = ''
  void store.ask(tabId, question)
}

const close = () => {
  store.close(tabId)
  emit('close')
}

// Handled here, so the same Esc neither stops Claude nor counts towards the rewind's Esc Esc.
const handleEscape = (event: KeyboardEvent) => {
  if (event.isComposing) return
  event.preventDefault()
  close()
}

// The newest question at the top of the list: its answer is read from the start.
const showNewest = () => {
  const newest = list.value?.lastElementChild
  if (list.value && newest instanceof HTMLElement) list.value.scrollTop = newest.offsetTop
}
watch([exchanges, isOpen], showNewest, { flush: 'post' })
watch(
  () => store.focusTabId === tabId,
  async (isWanted) => {
    if (!isWanted) return
    store.focusTabId = null
    await nextTick()
    const input: unknown = field.value?.$el
    if (input instanceof HTMLElement) input.focus()
  },
  { immediate: true }
)
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="translate-y-1 opacity-0"
    leave-active-class="transition-opacity duration-100 ease-out"
    leave-to-class="opacity-0"
  >
    <section
      v-if="isOpen"
      class="mb-2 flex flex-col gap-2 rounded-xl border border-border bg-card p-3"
      :aria-label="t('side_question.title')"
      @keydown.esc="handleEscape"
    >
      <header class="flex items-center gap-2">
        <MessageCircleDashed class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <h2 class="min-w-0 flex-1 truncate text-small font-semibold">
          {{ t('side_question.title') }}
        </h2>
        <NchIconButton :label="t('side_question.close')" size="icon-sm" @click="close">
          <X class="size-4" aria-hidden="true" />
        </NchIconButton>
      </header>
      <p v-if="!exchanges.length" class="text-small text-muted-foreground">
        {{ t('side_question.hint') }}
      </p>
      <div v-else class="relative">
        <!-- At most two fifths of what the phone's keyboard leaves, so the chat stays in view. -->
        <ul
          ref="list"
          role="log"
          tabindex="0"
          :aria-label="t('side_question.title')"
          class="relative flex max-h-[min(22rem,calc((100dvh-var(--keyboard-offset,0px))*0.4))] flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <li
            v-for="{ id, question, state } in exchanges"
            :key="id"
            class="message-fade flex flex-col gap-1"
          >
            <div class="flex items-start gap-2">
              <p class="min-w-0 flex-1 text-small font-medium break-words whitespace-pre-wrap">
                {{ question }}
              </p>
              <NchIconButton
                v-if="state.kind === 'answered'"
                :label="t('side_question.copy')"
                size="icon-sm"
                class="-my-1 shrink-0"
                @click="copyText(state.answer)"
              >
                <Copy class="size-3.5" aria-hidden="true" />
              </NchIconButton>
            </div>
            <NchShimmerText
              v-if="state.kind === 'asking'"
              :text="t('side_question.answering')"
              class="self-start text-small"
            />
            <ChatMarkdown
              v-else-if="state.kind === 'answered'"
              :text="state.answer"
              size="small"
              class="message-fade"
            />
            <div v-else class="message-fade flex flex-wrap items-center gap-2">
              <p class="min-w-0 text-small break-words text-critical">
                {{ t('side_question.failed', { reason: state.reason }) }}
              </p>
              <Button variant="outline" size="sm" @click="store.retry(tabId, id)">
                <RotateCcw class="size-3.5" aria-hidden="true" />
                {{ t('side_question.retry') }}
              </Button>
            </div>
          </li>
        </ul>
        <NchScrollEdge edge="top" :is-shown="hasMoreAbove" />
        <NchScrollEdge edge="bottom" :is-shown="hasMoreBelow" />
      </div>
      <form class="flex items-center gap-2" @submit.prevent="submit">
        <Input
          ref="field"
          v-model="draft"
          name="side-question"
          autocomplete="off"
          :aria-label="t('side_question.field_label')"
          :placeholder
        />
        <NchIconButton
          type="submit"
          variant="outline"
          size="icon-sm"
          class="shrink-0 rounded-full"
          :label="t('side_question.ask')"
          :disabled="!draft.trim()"
        >
          <ArrowUp class="size-4" aria-hidden="true" />
        </NchIconButton>
      </form>
    </section>
  </Transition>
</template>
