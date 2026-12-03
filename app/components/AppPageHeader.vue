<script setup lang="ts">
defineProps<{ title: string; description?: string; backTo?: string; backLabel?: string }>()
</script>

<template>
  <div class="mb-6 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
    <div class="min-w-0">
      <UButton
        v-if="backTo"
        :to="backTo"
        variant="link"
        color="neutral"
        size="sm"
        icon="i-lucide-arrow-left"
        class="-ml-2.5 mb-1"
      >
        {{ backLabel }}
      </UButton>
      <h1 class="truncate text-2xl font-semibold text-highlighted">{{ title }}</h1>
      <p v-if="description" class="mt-1 text-sm text-muted">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
