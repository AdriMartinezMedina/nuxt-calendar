<script setup lang="ts">
import { addDays, format } from 'date-fns'
import {
  FREE_SLOTS_DEFAULT_LIMIT,
  FREE_SLOTS_DEFAULT_WINDOW,
  FREE_SLOTS_MAX_DAYS,
} from '~~/shared/constants'
import type {
  ApiResponse,
  CalendarDetailDTO,
  FreeSlotDTO,
  FreeSlotsDTO,
  MemberDTO,
} from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const DATE_FORMAT = 'yyyy-MM-dd'
const DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480, 720]
const DAY_MS = 86_400_000

const { t, locale } = useI18n()
const route = useRoute()
const apiError = useApiError()
const { user } = useUserSession()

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

const today = new Date()
const form = reactive({
  members: members.value.map((m) => m.userId),
  from: format(today, DATE_FORMAT),
  to: format(addDays(today, 13), DATE_FORMAT),
  duration: 120,
  windowStart: FREE_SLOTS_DEFAULT_WINDOW.start as string,
  windowEnd: FREE_SLOTS_DEFAULT_WINDOW.end as string,
})

const durationItems = computed(() =>
  DURATIONS.map((value) => ({ value, label: durationLabel(value) })),
)
function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return t('overlap.minutes', { count: minutes })
  return rest === 0
    ? t('overlap.hours', { count: hours })
    : t('overlap.hoursMinutes', { h: hours, m: rest })
}

const formError = computed(() => {
  if (form.members.length === 0) return t('overlap.noMembers')
  const days = (Date.parse(form.to) - Date.parse(form.from)) / DAY_MS
  const valid =
    Number.isFinite(days) &&
    days >= 0 &&
    days < FREE_SLOTS_MAX_DAYS &&
    form.windowEnd > form.windowStart
  return valid ? '' : t('overlap.invalid')
})

const result = ref<FreeSlotsDTO | null>(null)
const loading = ref(false)
const loadError = ref('')

async function search() {
  if (formError.value) return
  loading.value = true
  loadError.value = ''
  try {
    const response = await $fetch<ApiResponse<FreeSlotsDTO>>(
      `/api/calendars/${id.value}/free-slots`,
      {
        query: {
          from: form.from,
          to: form.to,
          duration: form.duration,
          members: form.members.join(','),
          windowStart: form.windowStart,
          windowEnd: form.windowEnd,
          limit: FREE_SLOTS_DEFAULT_LIMIT,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      },
    )
    result.value = response.data
  } catch (e) {
    loadError.value = apiError(e)
  } finally {
    loading.value = false
  }
}
onMounted(search)

const timeZone = computed(() => result.value?.timezone)
const dateFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: timeZone.value,
    }),
)
const timeFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone.value,
    }),
)
const dateOf = (iso: string) => dateFormat.value.format(new Date(iso))
// Bloque de fecha de cada hueco: número grande + día de la semana y mes.
const dayPart = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale.value, { ...options, timeZone: timeZone.value })
    .format(new Date(iso))
    .replace('.', '')
const timeOf = (iso: string) => timeFormat.value.format(new Date(iso))
const minutesOf = (slot: FreeSlotDTO) =>
  (Date.parse(slot.suggestedEnd) - Date.parse(slot.suggestedStart)) / 60_000

const formOpen = ref(false)
const initialStart = ref<Date | null>(null)
const initialEnd = ref<Date | null>(null)
function createEvent(slot: FreeSlotDTO) {
  initialStart.value = new Date(slot.suggestedStart)
  initialEnd.value = new Date(slot.suggestedEnd)
  formOpen.value = true
}
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <CalendarHeader
        :calendar="calendar"
        section
        :title="t('overlap.title')"
        :description="t('overlap.description', { name: calendar.name })"
      />

      <div class="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-6">
        <form
          class="surface-card flex flex-col gap-4 p-4 sm:grid sm:grid-cols-2 sm:p-5 lg:sticky lg:top-22 lg:flex"
          data-testid="overlap-form"
          @submit.prevent="search"
        >
          <fieldset class="flex flex-col gap-2 sm:col-span-2">
            <legend class="mb-2 text-sm font-medium text-highlighted">
              {{ t('overlap.members') }}
            </legend>
            <div class="flex flex-wrap gap-2" data-testid="overlap-members">
              <label
                v-for="member in members"
                :key="member.userId"
                class="relative flex min-h-11 cursor-pointer items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm font-medium transition has-checked:border-inverted has-checked:bg-elevated has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary lg:min-h-10"
                :class="
                  form.members.includes(member.userId)
                    ? 'text-highlighted'
                    : 'border-default text-muted'
                "
              >
                <input
                  v-model="form.members"
                  type="checkbox"
                  :value="member.userId"
                  class="absolute inset-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
                  data-testid="overlap-member"
                />
                <MemberAvatar :name="member.name" :color="member.color" size="sm" />
                <span>
                  {{ member.name
                  }}<span v-if="member.userId === user?.id" class="text-muted">
                    ({{ t('common.you') }})</span
                  >
                </span>
                <UIcon
                  name="i-lucide-check"
                  class="size-4"
                  :class="form.members.includes(member.userId) ? '' : 'invisible'"
                  aria-hidden="true"
                />
              </label>
            </div>
          </fieldset>
          <UFormField :label="t('overlap.from')">
            <UInput v-model="form.from" type="date" class="w-full" data-testid="overlap-from" />
          </UFormField>
          <UFormField :label="t('overlap.to')">
            <UInput v-model="form.to" type="date" class="w-full" data-testid="overlap-to" />
          </UFormField>
          <UFormField :label="t('overlap.duration')">
            <USelect
              v-model="form.duration"
              :items="durationItems"
              class="w-full"
              data-testid="overlap-duration"
            />
          </UFormField>
          <div class="grid grid-cols-2 gap-2">
            <UFormField :label="t('overlap.windowStart')">
              <UInput
                v-model="form.windowStart"
                type="time"
                class="w-full"
                data-testid="overlap-window-start"
              />
            </UFormField>
            <UFormField :label="t('overlap.windowEnd')">
              <UInput
                v-model="form.windowEnd"
                type="time"
                class="w-full"
                data-testid="overlap-window-end"
              />
            </UFormField>
          </div>
          <p
            v-if="formError"
            class="text-sm text-error sm:col-span-2"
            role="alert"
            data-testid="overlap-form-error"
          >
            {{ formError }}
          </p>
          <UButton
            type="submit"
            block
            size="xl"
            icon="i-lucide-search"
            class="sm:col-span-2"
            :label="t('overlap.search')"
            :loading="loading"
            :disabled="!!formError"
            data-testid="overlap-search"
          />
        </form>

        <div class="min-w-0">
          <p v-if="loading && !result" class="text-sm text-muted" role="status">
            {{ t('overlap.loading') }}
          </p>
          <AppErrorState v-else-if="loadError" :message="loadError" @retry="search()" />
          <AppEmptyState
            v-else-if="result && result.slots.length === 0"
            icon="i-lucide-calendar-x"
            :title="t('overlap.emptyTitle')"
            :description="t('overlap.emptyDescription')"
            data-testid="overlap-empty"
          />
          <section v-else-if="result" :aria-busy="loading" :class="{ 'opacity-60': loading }">
            <h2 class="mb-3 font-heading text-lg font-semibold text-highlighted">
              {{ t('overlap.results') }}
              <span class="ml-1 text-sm font-medium text-muted tabular-nums">{{
                result.slots.length
              }}</span>
            </h2>
            <ul class="flex flex-col gap-3" data-testid="overlap-slots">
              <li
                v-for="slot in result.slots"
                :key="slot.suggestedStart"
                class="surface-card grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-4 sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:p-5"
                data-testid="overlap-slot"
                :data-start="slot.suggestedStart"
                :data-score="slot.score"
              >
                <div
                  class="flex flex-col items-center rounded-lg border border-default bg-muted py-2 text-center"
                  aria-hidden="true"
                >
                  <span class="text-[11px] font-semibold tracking-wide text-muted uppercase">{{
                    dayPart(slot.suggestedStart, { weekday: 'short' })
                  }}</span>
                  <span
                    class="font-heading text-2xl leading-none font-bold text-highlighted tabular-nums"
                    >{{ dayPart(slot.suggestedStart, { day: 'numeric' }) }}</span
                  >
                  <span class="text-[11px] font-medium text-muted uppercase">{{
                    dayPart(slot.suggestedStart, { month: 'short' })
                  }}</span>
                </div>
                <div class="flex min-w-0 flex-col gap-1">
                  <p class="sr-only">{{ dateOf(slot.suggestedStart) }}</p>
                  <p class="font-heading text-lg font-semibold text-highlighted tabular-nums">
                    {{ timeOf(slot.suggestedStart) }} – {{ timeOf(slot.suggestedEnd) }}
                    <span class="font-sans text-sm font-medium text-muted"
                      >({{ durationLabel(minutesOf(slot)) }})</span
                    >
                  </p>
                  <p class="text-sm text-muted">
                    {{
                      t('overlap.free', { start: timeOf(slot.startsAt), end: timeOf(slot.endsAt) })
                    }}
                  </p>
                  <div class="mt-1 flex items-center gap-2">
                    <UProgress
                      :model-value="slot.score"
                      :max="100"
                      size="sm"
                      color="success"
                      class="w-32"
                      :aria-label="t('overlap.score', { score: slot.score })"
                    />
                    <span class="text-xs font-medium text-muted tabular-nums">{{
                      t('overlap.score', { score: slot.score })
                    }}</span>
                  </div>
                </div>
                <UButton
                  v-if="canEdit"
                  icon="i-lucide-calendar-plus"
                  color="neutral"
                  variant="outline"
                  :label="t('overlap.create')"
                  :aria-label="
                    t('overlap.createAria', {
                      date: dateOf(slot.suggestedStart),
                      start: timeOf(slot.suggestedStart),
                      end: timeOf(slot.suggestedEnd),
                    })
                  "
                  class="col-span-2 justify-center sm:col-span-1"
                  data-testid="overlap-create"
                  @click="createEvent(slot)"
                />
              </li>
            </ul>
          </section>
        </div>
      </div>

      <EventFormModal
        v-model:open="formOpen"
        :calendar-id="calendar.id"
        :initial-start="initialStart"
        :initial-end="initialEnd"
        @saved="search()"
      />
    </template>
  </div>
</template>
