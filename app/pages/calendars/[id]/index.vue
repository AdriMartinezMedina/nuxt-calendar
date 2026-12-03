<script setup lang="ts">
import { addDays } from 'date-fns'
import type {
  ApiResponse,
  CalendarDetailDTO,
  EventDTO,
  MemberDTO,
  RecurrenceScope,
  ShiftAssignmentDTO,
  ShiftTemplateDTO,
} from '~~/shared/types/api'
import { shiftBandsOnDay } from '~~/shared/utils/shift-overlay'
import {
  AGENDA_DAYS,
  daysOf,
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
const sectionItems = computed(() => {
  const base = `/calendars/${id.value}`
  return [
    { label: t('calendar.overlap'), icon: 'i-lucide-calendar-search', to: `${base}/overlap` },
    { label: t('calendar.availability'), icon: 'i-lucide-user-check', to: `${base}/availability` },
    { label: t('calendar.polls'), icon: 'i-lucide-vote', to: `${base}/polls` },
    { label: t('calendar.activity'), icon: 'i-lucide-history', to: `${base}/activity` },
  ]
})

const view = computed(() => parseViewMode(route.query.view))
const anchor = computed(() => parseDateParam(route.query.date))
const member = computed(() => (typeof route.query.member === 'string' ? route.query.member : 'all'))

const range = computed(() => visibleRange(view.value, anchor.value))
const days = computed(() => daysOf(range.value))
const title = computed(() => formatPeriodTitle(view.value, anchor.value, locale.value))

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
const events = computed(() => eventsData.value?.data ?? [])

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
      <AppPageHeader
        :title="calendar.name"
        :description="calendar.description ?? undefined"
        back-to="/calendars"
        :back-label="t('calendar.back')"
      >
        <template #actions>
          <UButton
            v-if="canEdit"
            icon="i-lucide-plus"
            :label="t('events.new')"
            data-testid="new-event"
            @click="newEvent()"
          />
          <UButton
            :to="`/calendars/${calendar.id}/shifts`"
            color="neutral"
            variant="outline"
            icon="i-lucide-briefcase"
            :label="t('calendar.shifts')"
            data-testid="calendar-shifts"
          />
          <UDropdownMenu :items="sectionItems" :content="{ align: 'end' }">
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-ellipsis"
              :label="t('calendar.more')"
              data-testid="calendar-more"
            />
          </UDropdownMenu>
          <UButton
            :to="`/calendars/${calendar.id}/settings`"
            color="neutral"
            variant="outline"
            icon="i-lucide-settings"
            :label="t('calendar.settings')"
            data-testid="calendar-settings"
          />
        </template>
      </AppPageHeader>

      <CalendarToolbar
        :title="title"
        :view="view"
        :members="members"
        :member="member"
        :show-shifts="showShifts"
        @previous="goPrevious"
        @next="goNext"
        @today="goToday"
        @update:view="setQuery({ view: $event })"
        @update:member="setQuery({ member: $event })"
        @update:show-shifts="showShifts = $event"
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
