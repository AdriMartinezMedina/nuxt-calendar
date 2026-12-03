<script setup lang="ts">
defineProps<{ icon: string; title: string; description?: string }>()
</script>

<template>
  <div
    class="flex flex-col items-center gap-3 rounded-lg border border-dashed border-default px-6 py-12 text-center"
  >
    <UIcon :name="icon" class="size-10 text-dimmed" />
    <h2 class="text-lg font-medium text-highlighted">{{ title }}</h2>
    <p v-if="description" class="max-w-sm text-sm text-muted">{{ description }}</p>
    <slot />
  </div>
</template>
