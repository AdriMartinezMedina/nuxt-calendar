<script setup lang="ts">
import type { CalendarSummaryDTO } from '~~/shared/types/api'

defineProps<{ calendar: CalendarSummaryDTO }>()
const { t } = useI18n()
</script>

<template>
  <NuxtLink
    :to="`/calendars/${calendar.id}`"
    class="block rounded-lg border border-default bg-default p-4 transition hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
    data-testid="calendar-card"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="flex min-w-0 items-center gap-2">
        <span
          class="size-3 shrink-0 rounded-full"
          :style="{ backgroundColor: calendar.color }"
          aria-hidden="true"
        />
        <h2 class="truncate font-medium text-highlighted">{{ calendar.name }}</h2>
      </div>
      <UBadge :label="t(`roles.${calendar.role}`)" color="neutral" variant="subtle" />
    </div>
    <p v-if="calendar.description" class="mt-2 line-clamp-2 text-sm text-muted">
      {{ calendar.description }}
    </p>
    <p class="mt-3 flex items-center gap-1 text-xs text-muted">
      <UIcon name="i-lucide-users" class="size-4" />
      {{ t('calendars.members', { count: calendar.memberCount }, calendar.memberCount) }}
    </p>
  </NuxtLink>
</template>
