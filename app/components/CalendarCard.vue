<script setup lang="ts">
import type { CalendarSummaryDTO } from '~~/shared/types/api'

defineProps<{ calendar: CalendarSummaryDTO }>()
const { t } = useI18n()
</script>

<template>
  <NuxtLink
    :to="`/calendars/${calendar.id}`"
    class="surface-card flex h-full flex-col gap-4 p-5 transition hover:border-accented hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:min-h-48"
    data-testid="calendar-card"
  >
    <div class="flex items-start gap-3">
      <CalendarAvatar :name="calendar.name" :color="calendar.color" />
      <div class="min-w-0 flex-1">
        <h2 class="truncate font-heading text-lg font-semibold text-highlighted">
          {{ calendar.name }}
        </h2>
        <p v-if="calendar.description" class="mt-0.5 line-clamp-2 text-sm text-muted">
          {{ calendar.description }}
        </p>
      </div>
    </div>
    <div class="mt-auto flex items-center justify-between gap-3 border-t border-default pt-3">
      <RoleBadge :role="calendar.role" />
      <span class="flex items-center gap-1.5 text-[13px] text-muted tabular-nums">
        <UIcon name="i-lucide-users" class="size-4" />
        {{ t('calendars.members', { count: calendar.memberCount }, calendar.memberCount) }}
      </span>
    </div>
  </NuxtLink>
</template>
