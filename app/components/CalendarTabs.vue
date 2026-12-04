<script setup lang="ts">
const props = defineProps<{ calendarId: string }>()
const { t } = useI18n()
const route = useRoute()
const list = ref<HTMLElement | null>(null)

const tabs = computed(() => {
  const base = `/calendars/${props.calendarId}`
  return [
    { id: 'view', to: base, label: t('calendar.tabs.view'), icon: 'i-lucide-calendar' },
    { id: 'shifts', to: `${base}/shifts`, label: t('calendar.shifts'), icon: 'i-lucide-briefcase' },
    {
      id: 'overlap',
      to: `${base}/overlap`,
      label: t('calendar.tabs.overlap'),
      icon: 'i-lucide-calendar-search',
    },
    {
      id: 'availability',
      to: `${base}/availability`,
      label: t('calendar.availability'),
      icon: 'i-lucide-user-check',
    },
    { id: 'polls', to: `${base}/polls`, label: t('calendar.polls'), icon: 'i-lucide-vote' },
    {
      id: 'activity',
      to: `${base}/activity`,
      label: t('calendar.activity'),
      icon: 'i-lucide-history',
    },
    {
      id: 'settings',
      to: `${base}/settings`,
      label: t('calendar.settings'),
      icon: 'i-lucide-settings',
    },
  ]
})

const isActive = (tab: { id: string; to: string }) =>
  tab.id === 'view' ? route.path === tab.to : route.path.startsWith(tab.to)

// En móvil las pestañas se desplazan: la activa se trae a la vista.
onMounted(() => {
  const active = list.value?.querySelector<HTMLElement>('[aria-current="page"]')
  if (active && list.value) list.value.scrollLeft = active.offsetLeft - 16
})
</script>

<template>
  <nav
    :aria-label="t('calendar.tabs.label')"
    class="-mx-4 border-b border-default sm:mx-0"
    data-testid="calendar-tabs"
  >
    <ul ref="list" class="scrollbar-none flex gap-1 overflow-x-auto px-2 sm:px-0">
      <li v-for="tab in tabs" :key="tab.id" class="shrink-0">
        <NuxtLink
          :to="tab.to"
          class="relative flex h-11 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap transition-colors hover:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          :class="isActive(tab) ? 'font-semibold text-highlighted' : 'font-medium text-muted'"
          :aria-current="isActive(tab) ? 'page' : undefined"
          :data-testid="`calendar-${tab.id}`"
        >
          <UIcon :name="tab.icon" class="size-4 shrink-0" />
          {{ tab.label }}
          <span
            v-if="isActive(tab)"
            class="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-inverted"
            aria-hidden="true"
          />
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
