<script setup lang="ts">
defineProps<{ icon: string; title: string; description?: string }>()
</script>

<template>
  <div
    class="flex flex-col items-center gap-3 rounded-xl border border-dashed border-accented bg-default/60 px-6 py-12 text-center"
  >
    <span class="flex size-14 items-center justify-center rounded-full bg-elevated">
      <UIcon :name="icon" class="size-7 text-muted" />
    </span>
    <h2 class="font-heading text-lg font-semibold text-highlighted">{{ title }}</h2>
    <p v-if="description" class="max-w-sm text-sm text-muted">{{ description }}</p>
    <slot />
  </div>
</template>
