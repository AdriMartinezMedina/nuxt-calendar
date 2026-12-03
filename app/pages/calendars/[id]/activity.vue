<script setup lang="ts">
import type {
  ActivityDTO,
  ActivityPageDTO,
  ApiResponse,
  CalendarDetailDTO,
} from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const { t, te, locale } = useI18n()
const route = useRoute()
const apiError = useApiError()

const id = computed(() => route.params.id as string)
const {
  data: calendarData,
  error: calendarError,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const calendar = computed(() => calendarData.value?.data)

const items = ref<ActivityDTO[]>([])
const nextCursor = ref<string | null>(null)
const loading = ref(false)
const loaded = ref(false)
const failed = ref(false)
const loadingMore = ref(false)
const moreFailed = ref(false)

function fetchPage(before?: string) {
  return $fetch<ActivityPageDTO>(`/api/calendars/${id.value}/activity`, {
    query: { limit: 20, before },
  })
}

async function load() {
  loading.value = true
  failed.value = false
  try {
    const page = await fetchPage()
    items.value = page.data
    nextCursor.value = page.nextCursor
    loaded.value = true
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  moreFailed.value = false
  try {
    const page = await fetchPage(nextCursor.value)
    items.value = [...items.value, ...page.data]
    nextCursor.value = page.nextCursor
  } catch {
    moreFailed.value = true
  } finally {
    loadingMore.value = false
  }
}

// Solo en cliente: fechas y horas se muestran en la zona horaria del navegador.
onMounted(load)

const dayKey = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}
const dayFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long' }),
)
const timeFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }),
)
const dateTimeFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
)

const groups = computed(() => {
  const result: { key: string; label: string; entries: ActivityDTO[] }[] = []
  for (const entry of items.value) {
    const key = dayKey(entry.createdAt)
    let group = result[result.length - 1]
    if (group?.key !== key) {
      group = { key, label: dayFormat.value.format(new Date(entry.createdAt)), entries: [] }
      result.push(group)
    }
    group.entries.push(entry)
  }
  return result
})

function phrase(entry: ActivityDTO) {
  const m = entry.metadata
  const scope = m.masked ? 'eventMasked' : entry.entityType
  const date = (iso?: string) => (iso ? dateTimeFormat.value.format(new Date(iso)) : '')
  const role = (value?: string) => (value && te(`roles.${value}`) ? t(`roles.${value}`) : '')
  const count = (m.updated ?? 0) + (m.cleared ?? 0)
  return t(
    `activity.phrase.${scope}.${entry.action}`,
    {
      actor: entry.actor?.name ?? t('activity.someone'),
      title: m.title ?? '',
      name: m.name ?? '',
      code: m.code ?? '',
      member: m.memberName ?? '',
      status: m.status ? t(`activity.status.${m.status}`) : '',
      role: role(m.role),
      fromRole: role(m.fromRole),
      from: date(m.from),
      to: date(m.to),
      count,
    },
    count,
  )
}
</script>

<template>
  <div>
    <AppErrorState
      v-if="calendarError"
      :message="apiError(calendarError)"
      @retry="refreshCalendar()"
    />
    <template v-else-if="calendar">
      <AppPageHeader
        :title="t('activity.title')"
        :description="t('activity.description', { name: calendar.name })"
        :back-to="`/calendars/${calendar.id}`"
        :back-label="t('calendar.backToCalendar')"
      />

      <p v-if="loading && !loaded" class="text-sm text-muted" role="status">
        {{ t('common.loading') }}
      </p>
      <AppErrorState v-else-if="failed" :message="t('activity.loadError')" @retry="load()" />
      <AppEmptyState
        v-else-if="loaded && items.length === 0"
        icon="i-lucide-history"
        :title="t('activity.empty.title')"
        :description="t('activity.empty.description')"
        data-testid="activity-empty"
      />
      <div v-else-if="loaded" class="flex flex-col gap-6" data-testid="activity-list">
        <section v-for="group in groups" :key="group.key" data-testid="activity-day">
          <h2 class="mb-2 text-sm font-semibold capitalize text-muted">{{ group.label }}</h2>
          <ul class="divide-y divide-default rounded-lg border border-default">
            <li
              v-for="entry in group.entries"
              :key="entry.id"
              class="flex items-start justify-between gap-3 px-3 py-3 sm:px-4"
              data-testid="activity-item"
            >
              <p class="min-w-0 break-words text-sm text-highlighted">{{ phrase(entry) }}</p>
              <time class="shrink-0 text-xs text-muted" :datetime="entry.createdAt">
                {{ timeFormat.format(new Date(entry.createdAt)) }}
              </time>
            </li>
          </ul>
        </section>

        <div v-if="nextCursor" class="flex flex-col items-center gap-2">
          <p v-if="moreFailed" class="text-sm text-error" role="alert">
            {{ t('activity.loadError') }}
          </p>
          <UButton
            color="neutral"
            variant="outline"
            :label="t('activity.loadMore')"
            :loading="loadingMore"
            data-testid="activity-more"
            @click="loadMore()"
          />
        </div>
      </div>
    </template>
  </div>
</template>
