<script setup lang="ts">
import { RotateCw, Sparkles } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'

// The browser app runs an older build than the server has (`useStaleApp`). Same strip and same
// place as BridgeUnreachableNotice, notch and live region included.
const { t } = useI18n()

const reload = () => window.location.reload()
</script>

<template>
  <div class="border-b border-border bg-popover pt-(--notch) px-safe text-small">
    <div class="mx-auto flex w-full max-w-md items-center gap-3 py-2 pr-2 pl-4">
      <Sparkles class="size-4 shrink-0 text-brand" aria-hidden="true" />
      <p class="min-w-0 flex-1 text-pretty">{{ t('update.stale') }}</p>
      <Button
        variant="outline"
        size="sm"
        class="motion-press shrink-0 touch-manipulation"
        @click="reload"
      >
        <RotateCw class="size-3.5" aria-hidden="true" />
        {{ t('update.stale_reload') }}
      </Button>
    </div>
  </div>
</template>
