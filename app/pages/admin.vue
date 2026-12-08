<script setup lang="ts">
import type {
  AdminCalendarDTO,
  AdminStatsDTO,
  AdminUserDTO,
  ApiResponse,
} from '~~/shared/types/api'

definePageMeta({ middleware: 'admin' })

const { t } = useI18n()
useHead({ title: () => t('admin.title') })
const apiError = useApiError()
const route = useRoute()
const router = useRouter()

type Tab = 'users' | 'calendars' | 'events'
const TABS: Tab[] = ['users', 'calendars', 'events']

// Pestaña y calendario elegido viven en la URL: se pueden recargar y compartir.
const tab = computed<Tab>({
  get: () => (TABS.includes(route.query.tab as Tab) ? (route.query.tab as Tab) : 'users'),
  set: (value) => router.replace({ query: { ...route.query, tab: value } }),
})
const selectedCalendar = computed<string | null>({
  get: () => (typeof route.query.calendar === 'string' ? route.query.calendar : null),
  set: (value) => router.replace({ query: { ...route.query, calendar: value ?? undefined } }),
})
const query = ref('')
watch(tab, () => (query.value = ''))

function showCalendarEvents(calendarId: string) {
  router.replace({ query: { ...route.query, tab: 'events', calendar: calendarId } })
}

const [stats, users, calendars] = await Promise.all([
  useFetch<ApiResponse<AdminStatsDTO>>('/api/admin/stats'),
  useFetch<ApiResponse<AdminUserDTO[]>>('/api/admin/users'),
  useFetch<ApiResponse<AdminCalendarDTO[]>>('/api/admin/calendars'),
])
const userList = computed(() => users.data.value?.data ?? [])
const calendarList = computed(() => calendars.data.value?.data ?? [])
const loadError = computed(() => users.error.value ?? calendars.error.value)

function retry() {
  stats.refresh()
  users.refresh()
  calendars.refresh()
}

const tabs = computed(() => [
  { id: 'users' as const, label: t('admin.tabs.users'), count: userList.value.length },
  { id: 'calendars' as const, label: t('admin.tabs.calendars'), count: calendarList.value.length },
  { id: 'events' as const, label: t('admin.tabs.events'), count: stats.data.value?.data.events },
])
const searchPlaceholder = computed(
  () =>
    ({
      users: t('admin.searchUsers'),
      calendars: t('admin.searchCalendars'),
      events: t('admin.searchEvents'),
    })[tab.value],
)
</script>

<template>
  <div>
    <AppPageHeader
      :eyebrow="t('admin.eyebrow')"
      :title="t('admin.title')"
      :description="t('admin.subtitle')"
    />

    <AdminStats :stats="stats.data.value?.data" :loading="stats.pending.value" />

    <div
      class="mb-4 flex flex-col gap-2 border-b border-default sm:flex-row sm:items-center sm:justify-between"
    >
      <div
        role="tablist"
        :aria-label="t('admin.tabs.label')"
        class="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-2 sm:mx-0 sm:px-0"
      >
        <button
          v-for="item in tabs"
          :id="`admin-tab-${item.id}`"
          :key="item.id"
          type="button"
          role="tab"
          :aria-selected="tab === item.id"
          aria-controls="admin-panel"
          class="relative flex h-11 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm whitespace-nowrap transition-colors hover:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          :class="
            tab === item.id
              ? 'font-semibold text-highlighted after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-primary'
              : 'font-medium text-muted'
          "
          :data-testid="`admin-tab-${item.id}`"
          @click="tab = item.id"
        >
          {{ item.label }}
          <span v-if="item.count !== undefined" class="font-medium text-muted tabular-nums">
            {{ item.count }}
          </span>
        </button>
      </div>
      <UInput
        v-model="query"
        type="search"
        icon="i-lucide-search"
        :placeholder="searchPlaceholder"
        :aria-label="t('admin.search')"
        class="mb-2 w-full sm:w-72"
        data-testid="admin-search"
      />
    </div>

    <div id="admin-panel" role="tabpanel" :aria-labelledby="`admin-tab-${tab}`">
      <AppErrorState v-if="loadError" :message="apiError(loadError)" @retry="retry" />
      <AdminUsersTable
        v-else-if="tab === 'users'"
        :users="userList"
        :query="query"
        @changed="retry"
      />
      <AdminCalendarsPanel
        v-else-if="tab === 'calendars'"
        v-model:selected="selectedCalendar"
        :calendars="calendarList"
        :query="query"
        @show-events="showCalendarEvents"
      />
      <AdminEventsTable
        v-else
        v-model:calendar="selectedCalendar"
        :query="query"
        :calendars="calendarList"
      />
    </div>
  </div>
</template>
