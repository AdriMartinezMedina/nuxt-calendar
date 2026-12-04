<script setup lang="ts">
defineProps<{
  title: string
  description?: string
  /** Línea pequeña sobre el título (p. ej. un saludo). */
  eyebrow?: string
  backTo?: string
  backLabel?: string
}>()
</script>

<template>
  <div class="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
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
      <p v-if="eyebrow" class="mb-1 text-sm font-medium text-muted">{{ eyebrow }}</p>
      <h1
        class="font-heading text-2xl leading-tight font-bold break-words text-highlighted sm:text-[1.75rem]"
      >
        {{ title }}
      </h1>
      <p v-if="description" class="mt-1 text-sm text-muted sm:text-[15px]">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
