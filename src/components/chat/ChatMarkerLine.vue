<script setup lang="ts">
import type { Component } from 'vue'

// Something that happened to the chat, not said by anyone: "compacted", "stopped", a new model.
defineProps<{ icon: Component; text: string }>()
</script>

<template>
  <div class="flex items-center gap-3 self-stretch py-2 text-meta text-muted-foreground">
    <span class="h-px flex-1 bg-border" aria-hidden="true" />
    <component :is="icon" class="size-4 shrink-0" aria-hidden="true" />
    {{ text }}
    <span class="h-px flex-1 bg-border" aria-hidden="true" />
  </div>
</template>
