<script setup lang="ts">
// Something that happened to the chat, not said by anyone: "compacted", "stopped", a new model.
// The slot holds its icon.
defineProps<{ text: string }>()
</script>

<template>
  <div class="flex items-center gap-3 self-stretch py-2 text-meta text-muted-foreground">
    <span class="h-px flex-1 bg-border" aria-hidden="true" />
    <slot />
    {{ text }}
    <span class="h-px flex-1 bg-border" aria-hidden="true" />
  </div>
</template>
