<script setup lang="ts">
import type { AdminStatsDTO } from '~~/shared/types/api'

const props = defineProps<{ stats: AdminStatsDTO | null | undefined; loading?: boolean }>()
const { t } = useI18n()

const tiles = computed(() => {
  const s = props.stats
  if (!s) return []
  return [
    {
      id: 'users',
      label: t('admin.stats.users'),
      value: s.users,
      hint: `${t('admin.stats.admins', { n: s.admins }, s.admins)} · ${t('admin.stats.newUsers', { n: s.newUsers }, s.newUsers)}`,
    },
    {
      id: 'calendars',
      label: t('admin.stats.calendars'),
      value: s.calendars,
      hint: t('admin.stats.memberships', { n: s.memberships }, s.memberships),
    },
    {
      id: 'events',
      label: t('admin.stats.events'),
      value: s.events,
      hint: t('admin.stats.upcoming', { n: s.upcomingEvents }),
    },
    {
      id: 'polls',
      label: t('admin.stats.polls'),
      value: s.openPolls,
      hint: t('admin.stats.pollsHint'),
    },
  ]
})
</script>

<template>
  <section
    :aria-label="t('admin.stats.label')"
    class="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
  >
    <template v-if="loading && !stats">
      <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-xl" />
    </template>
    <div
      v-for="tile in tiles"
      v-else
      :key="tile.id"
      class="min-w-0 rounded-xl border border-default bg-default p-4 shadow-xs dark:shadow-none"
      :data-testid="`admin-stat-${tile.id}`"
    >
      <p class="text-sm text-muted">{{ tile.label }}</p>
      <p
        class="mt-1 font-heading text-[1.75rem] leading-tight font-bold text-highlighted tabular-nums"
        data-testid="admin-stat-value"
      >
        {{ tile.value }}
      </p>
      <p class="mt-0.5 text-xs font-medium text-muted">{{ tile.hint }}</p>
    </div>
  </section>
</template>
