<script setup lang="ts">
import type {
  ActivityDTO,
  ActivityEntityType,
  ActivityPageDTO,
  ApiResponse,
  CalendarDetailDTO,
  MemberDTO,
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
const { data: membersData } = await useFetch<ApiResponse<MemberDTO[]>>(
  () => `/api/calendars/${id.value}/members`,
)
const memberColor = computed(
  () => new Map((membersData.value?.data ?? []).map((m) => [m.userId, m.color])),
)

const ENTITY_ICONS: Record<ActivityEntityType, string> = {
  event: 'i-lucide-calendar',
  shift_template: 'i-lucide-layout-list',
  shift_assignment: 'i-lucide-briefcase',
  availability: 'i-lucide-user-check',
  member: 'i-lucide-users',
  calendar: 'i-lucide-settings',
  poll: 'i-lucide-vote',
}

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

// «Hoy» y «Ayer» para los dos últimos días; el resto, con la fecha completa.
function dayLabel(iso: string) {
  const now = new Date()
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (dayKey(iso) === dayKey(now.toISOString())) return t('common.today')
  if (dayKey(iso) === dayKey(yesterday.toISOString())) return t('activity.yesterday')
  return capitalizeFirst(dayFormat.value.format(new Date(iso)))
}

const groups = computed(() => {
  const result: { key: string; label: string; entries: ActivityDTO[] }[] = []
  for (const entry of items.value) {
    const key = dayKey(entry.createdAt)
    let group = result[result.length - 1]
    if (group?.key !== key) {
      group = { key, label: dayLabel(entry.createdAt), entries: [] }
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
      <CalendarHeader
        :calendar="calendar"
        section
        :title="t('activity.title')"
        :description="t('activity.description', { name: calendar.name })"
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
        <section
          v-for="group in groups"
          :key="group.key"
          class="surface-card overflow-hidden"
          data-testid="activity-day"
        >
          <h2
            class="border-b border-default bg-muted px-4 py-2 text-xs font-semibold tracking-wide text-muted uppercase sm:px-5"
          >
            {{ group.label }}
          </h2>
          <ol class="px-4 py-2 sm:px-5">
            <li
              v-for="(entry, index) in group.entries"
              :key="entry.id"
              class="relative flex items-start gap-3 py-3"
              data-testid="activity-item"
            >
              <span
                v-if="index < group.entries.length - 1"
                class="absolute top-12 bottom-0 left-4 w-px bg-(--ui-border)"
                aria-hidden="true"
              />
              <span class="relative shrink-0">
                <MemberAvatar
                  v-if="entry.actor"
                  :name="entry.actor.name"
                  :color="memberColor.get(entry.actor.id) ?? '#a8a29e'"
                  size="md"
                />
                <span
                  v-else
                  class="flex size-8 items-center justify-center rounded-full bg-elevated"
                  aria-hidden="true"
                >
                  <UIcon name="i-lucide-eye-off" class="size-4 text-muted" />
                </span>
                <span
                  class="absolute -right-1 -bottom-1 flex size-4.5 items-center justify-center rounded-full border border-default bg-default"
                  aria-hidden="true"
                >
                  <UIcon :name="ENTITY_ICONS[entry.entityType]" class="size-2.5 text-muted" />
                </span>
              </span>
              <p class="min-w-0 flex-1 pt-1.5 text-sm break-words text-highlighted">
                {{ phrase(entry) }}
              </p>
              <time
                class="shrink-0 pt-1.5 text-xs text-muted tabular-nums"
                :datetime="entry.createdAt"
              >
                {{ timeFormat.format(new Date(entry.createdAt)) }}
              </time>
            </li>
          </ol>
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
