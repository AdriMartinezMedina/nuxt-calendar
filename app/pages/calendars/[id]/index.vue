<script setup lang="ts">
import { addDays } from 'date-fns'
import type {
  ApiResponse,
  CalendarDetailDTO,
  EventColorMode,
  EventDTO,
  MemberDTO,
  RecurrenceScope,
  ShiftAssignmentDTO,
  ShiftTemplateDTO,
} from '~~/shared/types/api'
import { shiftBandsOnDay } from '~~/shared/utils/shift-overlay'
import { eventDisplayColor } from '~~/shared/utils/preferences'
import {
  AGENDA_DAYS,
  daysOf,
  defaultEventStart,
  formatPeriodTitle,
  parseDateParam,
  parseViewMode,
  shiftAnchor,
  toDateParam,
  visibleRange,
  type ViewMode,
} from '~~/shared/utils/calendar-view'

definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const apiError = useApiError()

const id = computed(() => route.params.id as string)
const {
  data: calendarData,
  error,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const { data: membersData } = await useFetch<ApiResponse<MemberDTO[]>>(
  () => `/api/calendars/${id.value}/members`,
)
const calendar = computed(() => calendarData.value?.data)
const members = computed(() => membersData.value?.data ?? [])
const canEdit = computed(() => calendar.value?.role !== 'viewer')
const memberNames = computed(() => members.value.map((m) => m.name).join(', '))

const { preferences, save: savePreferences } = usePreferences()
const view = computed(() =>
  route.query.view ? parseViewMode(route.query.view) : preferences.value.defaultView,
)
const anchor = computed(() => parseDateParam(route.query.date))
const member = computed(() => (typeof route.query.member === 'string' ? route.query.member : 'all'))

const weekStart = computed(() => preferences.value.weekStart)
const range = computed(() => visibleRange(view.value, anchor.value, weekStart.value))
const days = computed(() => daysOf(range.value))
const title = computed(() =>
  formatPeriodTitle(view.value, anchor.value, locale.value, weekStart.value),
)

const {
  data: eventsData,
  error: eventsError,
  status,
  refresh: refreshEvents,
} = await useFetch<ApiResponse<EventDTO[]>>(() => `/api/calendars/${id.value}/events`, {
  server: false,
  query: computed(() => ({
    from: range.value.from.toISOString(),
    to: range.value.to.toISOString(),
    ...(member.value !== 'all' ? { member: member.value } : {}),
  })),
})
// Cada evento se pinta con el color que pide el modo elegido (propio, persona o categoría).
const events = computed(() =>
  (eventsData.value?.data ?? []).map((event) => ({
    ...event,
    color: eventDisplayColor(event, preferences.value),
  })),
)

async function setColorMode(mode: EventColorMode) {
  try {
    await savePreferences({ eventColorMode: mode })
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  }
}

const showShifts = ref(true)
const { data: templatesData } = await useFetch<ApiResponse<ShiftTemplateDTO[]>>(
  () => `/api/calendars/${id.value}/shift-templates`,
)
const { data: shiftsData } = await useFetch<ApiResponse<ShiftAssignmentDTO[]>>(
  () => `/api/calendars/${id.value}/shifts`,
  {
    server: false,
    query: computed(() => ({
      from: toDateParam(addDays(days.value[0]!, -1)),
      to: toDateParam(days.value[days.value.length - 1]!),
    })),
  },
)
// Con el filtro por miembro activo, la capa de turnos solo muestra a esa persona.
const bands = computed(() => {
  if (!showShifts.value || view.value === 'agenda') return undefined
  const visible =
    member.value === 'all' ? members.value : members.value.filter((m) => m.userId === member.value)
  const assignments = shiftsData.value?.data ?? []
  const templates = templatesData.value?.data ?? []
  return Object.fromEntries(
    days.value.map((day) => {
      const key = toDateParam(day)
      return [key, shiftBandsOnDay(key, assignments, templates, visible)]
    }),
  )
})

function setQuery(patch: { view?: ViewMode; date?: Date; member?: string }) {
  const next = {
    view: patch.view ?? view.value,
    date: toDateParam(patch.date ?? anchor.value),
    member: patch.member ?? member.value,
  }
  router.push({
    query: {
      view: next.view,
      date: next.date,
      ...(next.member !== 'all' ? { member: next.member } : {}),
    },
  })
}

const goPrevious = () => setQuery({ date: shiftAnchor(view.value, anchor.value, -1) })
const goNext = () => setQuery({ date: shiftAnchor(view.value, anchor.value, 1) })
const goToday = () => setQuery({ date: new Date() })
const openDay = (day: Date) => setQuery({ view: 'day', date: day })

const selectedId = ref<string | null>(null)
const detailOpen = ref(false)
const selected = computed(() => events.value.find((e) => e.id === selectedId.value) ?? null)
const formOpen = ref(false)
const editing = ref<EventDTO | null>(null)
const initialStart = ref<Date | null>(null)
const confirmDelete = ref(false)
const scopeDelete = ref(false)
const deleting = ref(false)

function selectEvent(event: EventDTO) {
  selectedId.value = event.id
  detailOpen.value = true
}

function newEvent(start: Date | null = null) {
  editing.value = null
  initialStart.value = start
  formOpen.value = true
}

function editEvent(event: EventDTO) {
  detailOpen.value = false
  editing.value = event
  initialStart.value = null
  formOpen.value = true
}

function askDelete() {
  detailOpen.value = false
  if (selected.value?.recurrence) scopeDelete.value = true
  else confirmDelete.value = true
}

async function removeEvent(scope: RecurrenceScope = 'all') {
  if (!selectedId.value) return
  deleting.value = true
  try {
    await $fetch(`/api/calendars/${id.value}/events/${encodeURIComponent(selectedId.value)}`, {
      method: 'DELETE',
      query: { scope },
    })
    toast.add({ title: t('events.deleted'), color: 'success' })
    confirmDelete.value = false
    scopeDelete.value = false
    selectedId.value = null
    await refreshEvents()
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    deleting.value = false
  }
}

const agendaDays = computed(() =>
  Array.from({ length: AGENDA_DAYS }, (_, index) => addDays(range.value.from, index)),
)
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <CalendarHeader
        :calendar="calendar"
        :title="calendar.name"
        :description="calendar.description ?? undefined"
      >
        <template #actions>
          <NuxtLink
            v-if="members.length > 1"
            :to="`/calendars/${calendar.id}/settings`"
            class="hidden items-center -space-x-2 rounded-full focus-visible:outline-2 focus-visible:outline-primary sm:flex"
            :aria-label="t('calendar.membersLabel', { names: memberNames })"
          >
            <MemberAvatar
              v-for="item in members.slice(0, 5)"
              :key="item.userId"
              :name="item.name"
              :color="item.color"
              class="ring-2 ring-(--app-canvas)"
            />
          </NuxtLink>
          <UButton
            v-if="canEdit"
            icon="i-lucide-plus"
            :label="t('events.new')"
            class="max-sm:fixed max-sm:right-4 max-sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom))] max-sm:z-20 max-sm:size-14 max-sm:justify-center max-sm:rounded-full max-sm:shadow-[0_8px_24px_rgb(28_25_23/0.24)] dark:max-sm:ring-2 dark:max-sm:ring-accented"
            :ui="{ label: 'max-sm:sr-only', leadingIcon: 'max-sm:size-6' }"
            data-testid="new-event"
            @click="newEvent(defaultEventStart(view, anchor, range))"
          />
        </template>
      </CalendarHeader>

      <CalendarToolbar
        :title="title"
        :view="view"
        :members="members"
        :member="member"
        :show-shifts="showShifts"
        :color-mode="preferences.eventColorMode"
        @previous="goPrevious"
        @next="goNext"
        @today="goToday"
        @update:view="setQuery({ view: $event })"
        @update:member="setQuery({ member: $event })"
        @update:show-shifts="showShifts = $event"
        @update:color-mode="setColorMode"
      />
      <CalendarColorLegend
        :mode="preferences.eventColorMode"
        :members="members"
        :category-colors="preferences.categoryColors"
      />

      <AppErrorState
        v-if="eventsError"
        class="mb-4"
        :message="t('views.loadError')"
        @retry="refreshEvents()"
      />
      <ClientOnly>
        <div :class="{ 'opacity-60': status === 'pending' }" :aria-busy="status === 'pending'">
          <CalendarMonthView
            v-if="view === 'month'"
            :days="days"
            :anchor="anchor"
            :events="events"
            :bands="bands"
            @select-day="openDay"
            @select-event="selectEvent"
          />
          <CalendarTimeGrid
            v-else-if="view === 'week' || view === 'day'"
            :days="days"
            :events="events"
            :bands="bands"
            :can-create="canEdit"
            @select-day="openDay"
            @select-event="selectEvent"
            @create="newEvent"
          />
          <CalendarAgendaView
            v-else
            :days="agendaDays"
            :events="events"
            @select-event="selectEvent"
          />
        </div>
      </ClientOnly>

      <EventDetailModal
        v-model:open="detailOpen"
        :calendar-id="calendar.id"
        :event="selected"
        :can-edit="canEdit"
        @changed="refreshEvents()"
        @edit="editEvent"
        @delete="askDelete"
      />
      <EventFormModal
        v-model:open="formOpen"
        :calendar-id="calendar.id"
        :event="editing"
        :initial-start="initialStart"
        @saved="refreshEvents()"
      />
      <ConfirmDialog
        v-model:open="confirmDelete"
        :title="t('events.deleteTitle')"
        :description="t('events.deleteConfirm')"
        :confirm-label="t('common.delete')"
        :loading="deleting"
        @confirm="removeEvent('all')"
      />
      <EventScopeModal v-model:open="scopeDelete" :loading="deleting" @confirm="removeEvent" />
    </template>
  </div>
</template>
