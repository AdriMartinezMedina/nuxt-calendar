<script setup lang="ts">
import type { AdminEventDTO } from '~~/shared/types/api'

/** Título de un evento del panel: punto de color, candado si es privado y «Ocupado/a» si va redactado. */
defineProps<{ event: AdminEventDTO }>()
const { t } = useI18n()
</script>

<template>
  <span class="flex min-w-0 items-center gap-2">
    <span
      class="size-2 shrink-0 rounded-full"
      :style="{ backgroundColor: event.color }"
      aria-hidden="true"
    />
    <span
      class="truncate font-medium"
      :class="event.masked ? 'text-muted italic' : 'text-highlighted'"
      data-testid="admin-event-title"
    >
      {{ event.masked ? t('events.busy') : event.title }}
    </span>
    <UIcon
      v-if="event.private"
      name="i-lucide-lock"
      class="size-3.5 shrink-0 text-muted"
      :aria-label="t('admin.events.private')"
      role="img"
    />
  </span>
</template>
