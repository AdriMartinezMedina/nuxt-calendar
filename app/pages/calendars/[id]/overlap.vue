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
      <AppPageHeader
        :title="t('overlap.title')"
        :description="t('overlap.description', { name: calendar.name })"
        :back-to="`/calendars/${calendar.id}`"
        :back-label="t('calendar.backToCalendar')"
      />

      <form
        class="mb-6 grid gap-4 rounded-lg border border-default p-4 sm:grid-cols-2 lg:grid-cols-4"
        data-testid="overlap-form"
        @submit.prevent="search"
      >
        <fieldset class="flex flex-col gap-2 sm:col-span-2 lg:col-span-4">
          <legend class="mb-1 text-sm font-medium text-highlighted">
            {{ t('overlap.members') }}
          </legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2" data-testid="overlap-members">
            <label
              v-for="member in members"
              :key="member.userId"
              class="flex min-h-11 items-center gap-2 text-sm text-highlighted"
            >
              <input
                v-model="form.members"
                type="checkbox"
                :value="member.userId"
                class="size-4"
                data-testid="overlap-member"
              />
              <span
                class="size-3 shrink-0 rounded-full"
                :style="{ backgroundColor: member.color }"
                aria-hidden="true"
              />
              <span>
                {{ member.name
                }}<span v-if="member.userId === user?.id" class="text-muted">
                  ({{ t('common.you') }})</span
                >
              </span>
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
          class="text-sm text-error sm:col-span-2 lg:col-span-4"
          role="alert"
          data-testid="overlap-form-error"
        >
          {{ formError }}
        </p>
        <div class="sm:col-span-2 sm:justify-self-end lg:col-span-4">
          <UButton
            type="submit"
            block
            icon="i-lucide-search"
            :label="t('overlap.search')"
            :loading="loading"
            :disabled="!!formError"
            data-testid="overlap-search"
          />
        </div>
      </form>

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
        <h2 class="mb-2 text-sm font-semibold text-muted">{{ t('overlap.results') }}</h2>
        <ul class="flex flex-col gap-3" data-testid="overlap-slots">
          <li
            v-for="slot in result.slots"
            :key="slot.suggestedStart"
            class="flex flex-col gap-3 rounded-lg border border-default p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4"
            data-testid="overlap-slot"
            :data-start="slot.suggestedStart"
            :data-score="slot.score"
          >
            <div class="flex min-w-0 flex-col gap-1">
              <p class="text-sm font-medium capitalize text-highlighted">
                {{ dateOf(slot.suggestedStart) }}
              </p>
              <p class="text-sm text-highlighted">
                {{ timeOf(slot.suggestedStart) }} – {{ timeOf(slot.suggestedEnd) }}
                <span class="text-muted">({{ durationLabel(minutesOf(slot)) }})</span>
              </p>
              <p class="text-xs text-muted">
                {{ t('overlap.free', { start: timeOf(slot.startsAt), end: timeOf(slot.endsAt) }) }}
              </p>
              <div class="flex items-center gap-2">
                <UProgress
                  :model-value="slot.score"
                  :max="100"
                  size="sm"
                  class="w-28"
                  :aria-label="t('overlap.score', { score: slot.score })"
                />
                <span class="text-xs text-muted">{{
                  t('overlap.score', { score: slot.score })
                }}</span>
              </div>
            </div>
            <UButton
              v-if="canEdit"
              icon="i-lucide-calendar-plus"
              :label="t('overlap.create')"
              :aria-label="
                t('overlap.createAria', {
                  date: dateOf(slot.suggestedStart),
                  start: timeOf(slot.suggestedStart),
                  end: timeOf(slot.suggestedEnd),
                })
              "
              class="justify-center"
              data-testid="overlap-create"
              @click="createEvent(slot)"
            />
          </li>
        </ul>
      </section>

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
