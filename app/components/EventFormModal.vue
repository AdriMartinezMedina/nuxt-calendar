<script setup lang="ts">
import { addHours, addMinutes, format } from 'date-fns'
import {
  EVENT_CATEGORIES,
  MEMBER_COLORS,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_SCOPES,
} from '~~/shared/constants'
import { buildEventSchema, type EventFormInput } from '~~/shared/schemas/event'
import type {
  ApiResponse,
  EventDTO,
  RecurrenceFrequency,
  RecurrenceRule,
  RecurrenceScope,
} from '~~/shared/types/api'

const props = defineProps<{
  calendarId: string
  event?: EventDTO | null
  initialStart?: Date | null
  initialEnd?: Date | null
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [event: EventDTO] }>()
const { t, locale } = useI18n()
const toast = useToast()
const apiError = useApiError()

const DATE_FMT = 'yyyy-MM-dd'
const DATETIME_FMT = "yyyy-MM-dd'T'HH:mm"
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

const schema = computed(() => buildEventSchema(t))
const loading = ref(false)
const error = ref('')
const state = reactive<EventFormInput>(blank())

const FREQUENCY_NONE = 'none'
const repeat = ref<'none' | RecurrenceFrequency>(FREQUENCY_NONE)
const interval = ref(1)
const weekdays = ref<number[]>([])
const endMode = ref<'never' | 'until' | 'count'>('never')
const until = ref('')
const count = ref(10)
const scope = ref<RecurrenceScope>('single')

const inSeries = computed(() => !!props.event?.recurrence)
const { user } = useUserSession()
const canSetPrivate = computed(() => !props.event || props.event.createdBy.id === user.value?.id)
// Las excepciones de una serie heredan siempre su privacidad.
const privacyLocked = computed(
  () => !!props.event?.seriesId && (!props.event.recurrence || scope.value === 'single'),
)
const showRepeat = computed(() => !inSeries.value || scope.value !== 'single')

const frequencyItems = computed(() => [
  { value: FREQUENCY_NONE, label: t('events.recurrence.none') },
  ...RECURRENCE_FREQUENCIES.map((value) => ({ value, label: t(`events.recurrence.${value}`) })),
])
const endItems = computed(() => [
  { value: 'never', label: t('events.recurrence.endNever') },
  { value: 'until', label: t('events.recurrence.endUntil') },
  { value: 'count', label: t('events.recurrence.endCount') },
])
const scopeItems = computed(() =>
  RECURRENCE_SCOPES.map((value) => ({ value, label: t(`events.scope.${value}`) })),
)
const weekdayItems = computed(() =>
  Array.from({ length: 7 }, (_, index) => ({
    index,
    // 2024-01-01 fue lunes.
    label: new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(
      new Date(2024, 0, 1 + index),
    ),
  })),
)

function toggleWeekday(index: number) {
  weekdays.value = weekdays.value.includes(index)
    ? weekdays.value.filter((day) => day !== index)
    : [...weekdays.value, index]
}

function readRecurrence(rule: RecurrenceRule | null) {
  repeat.value = rule?.freq ?? FREQUENCY_NONE
  interval.value = rule?.interval ?? 1
  weekdays.value = rule?.weekdays ?? []
  endMode.value = rule?.until ? 'until' : rule?.count ? 'count' : 'never'
  until.value = rule?.until ?? ''
  count.value = rule?.count ?? 10
}

watchEffect(() => {
  if (repeat.value === FREQUENCY_NONE || !showRepeat.value) {
    state.recurrence = null
    return
  }
  state.recurrence = {
    freq: repeat.value,
    interval: interval.value,
    ...(repeat.value === 'weekly' && weekdays.value.length ? { weekdays: weekdays.value } : {}),
    ...(endMode.value === 'until' ? { until: until.value } : {}),
    ...(endMode.value === 'count' ? { count: count.value } : {}),
  }
})

function blank(): EventFormInput {
  return {
    title: '',
    description: '',
    location: '',
    allDay: false,
    start: '',
    end: '',
    timezone,
    color: null,
    category: 'other',
    private: false,
  }
}

function utcDate(iso: string, shiftDays = 0) {
  const date = new Date(iso)
  return format(
    new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + shiftDays),
    DATE_FMT,
  )
}

function fill() {
  error.value = ''
  const { event, initialStart, initialEnd } = props
  if (event) {
    Object.assign(state, {
      title: event.title,
      description: event.description ?? '',
      location: event.location ?? '',
      allDay: event.allDay,
      start: event.allDay
        ? utcDate(event.startsAt)
        : format(new Date(event.startsAt), DATETIME_FMT),
      end: event.allDay ? utcDate(event.endsAt, -1) : format(new Date(event.endsAt), DATETIME_FMT),
      timezone,
      color: event.color,
      category: event.category,
      private: event.private,
    })
    scope.value = event.id.includes('@') ? 'single' : 'all'
    readRecurrence(event.recurrence)
    return
  }
  scope.value = 'all'
  readRecurrence(null)
  const start = initialStart ?? addHours(new Date(), 1)
  if (!initialStart) {
    start.setMinutes(0, 0, 0)
  }
  Object.assign(state, blank(), {
    start: format(start, DATETIME_FMT),
    end: format(initialEnd ?? addMinutes(start, 60), DATETIME_FMT),
  })
}

watch(open, (value) => {
  if (value) fill()
})

watch(
  () => state.allDay,
  (allDay, previous) => {
    if (allDay === previous || !state.start) return
    state.start = allDay ? state.start.slice(0, 10) : `${state.start.slice(0, 10)}T09:00`
    state.end = allDay ? state.end.slice(0, 10) : `${state.end.slice(0, 10)}T10:00`
  },
)

watch(
  () => state.start,
  (start, previous) => {
    if (!start || !previous || state.end >= start) return
    state.end = state.allDay ? start : format(addMinutes(new Date(start), 60), DATETIME_FMT)
  },
)

const categoryItems = computed(() =>
  EVENT_CATEGORIES.map((value) => ({ value, label: t(`events.categories.${value}`) })),
)

async function submit() {
  loading.value = true
  error.value = ''
  const editing = props.event
  try {
    const { data } = await $fetch<ApiResponse<EventDTO>>(
      editing
        ? `/api/calendars/${props.calendarId}/events/${encodeURIComponent(editing.id)}`
        : `/api/calendars/${props.calendarId}/events`,
      {
        method: editing ? 'PATCH' : 'POST',
        query: editing && inSeries.value ? { scope: scope.value } : undefined,
        body: { ...state },
      },
    )
    toast.add({ title: t(editing ? 'events.updated' : 'events.created'), color: 'success' })
    open.value = false
    emit('saved', data)
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" :title="event ? t('events.edit') : t('events.new')">
    <template #body>
      <UForm
        :schema="schema"
        :state="state"
        id="event-form-el"
        class="flex flex-col gap-6"
        data-testid="event-form"
        @submit="submit"
      >
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
        <section class="flex flex-col gap-4" aria-labelledby="event-section-what">
          <h3
            id="event-section-what"
            class="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {{ t('events.sections.what') }}
          </h3>
          <UFormField v-if="inSeries" :label="t('events.scope.label')">
            <URadioGroup v-model="scope" :items="scopeItems" data-testid="scope-edit" />
          </UFormField>
          <UFormField name="title" :label="t('events.title')" required>
            <UInput v-model="state.title" class="w-full" maxlength="120" />
          </UFormField>
        </section>
        <section class="flex flex-col gap-4" aria-labelledby="event-section-when">
          <h3
            id="event-section-when"
            class="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {{ t('events.sections.when') }}
          </h3>
          <USwitch v-model="state.allDay" :label="t('events.allDay')" />
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField name="start" :label="t('events.start')" required>
              <UInput
                v-model="state.start"
                :type="state.allDay ? 'date' : 'datetime-local'"
                class="w-full"
              />
            </UFormField>
            <UFormField name="end" :label="t('events.end')" required>
              <UInput
                v-model="state.end"
                :type="state.allDay ? 'date' : 'datetime-local'"
                class="w-full"
              />
            </UFormField>
          </div>
          <template v-if="showRepeat">
            <UFormField name="recurrence" :label="t('events.recurrence.label')">
              <USelect
                v-model="repeat"
                :items="frequencyItems"
                class="w-full"
                data-testid="repeat"
              />
            </UFormField>
            <template v-if="repeat !== FREQUENCY_NONE">
              <UFormField name="recurrence.interval" :label="t('events.recurrence.every')">
                <div class="flex items-center gap-2">
                  <UInput
                    v-model.number="interval"
                    type="number"
                    min="1"
                    max="99"
                    class="w-24"
                    data-testid="repeat-interval"
                  />
                  <span class="text-sm text-muted">{{
                    t(`events.recurrence.unit.${repeat}`, interval)
                  }}</span>
                </div>
              </UFormField>
              <fieldset v-if="repeat === 'weekly'">
                <legend class="mb-1.5 text-sm font-medium text-highlighted">
                  {{ t('events.recurrence.weekdays') }}
                </legend>
                <div class="flex flex-wrap gap-1.5">
                  <UButton
                    v-for="day in weekdayItems"
                    :key="day.index"
                    size="md"
                    color="neutral"
                    class="min-w-10 justify-center rounded-full"
                    :variant="weekdays.includes(day.index) ? 'solid' : 'outline'"
                    :aria-pressed="weekdays.includes(day.index)"
                    :label="day.label"
                    :data-testid="`weekday-${day.index}`"
                    @click="toggleWeekday(day.index)"
                  />
                </div>
              </fieldset>
              <div class="grid gap-4 sm:grid-cols-2">
                <UFormField :label="t('events.recurrence.ends')">
                  <USelect
                    v-model="endMode"
                    :items="endItems"
                    class="w-full"
                    data-testid="repeat-end"
                  />
                </UFormField>
                <UFormField
                  v-if="endMode === 'until'"
                  name="recurrence.until"
                  :label="t('events.recurrence.until')"
                >
                  <UInput v-model="until" type="date" class="w-full" />
                </UFormField>
                <UFormField
                  v-if="endMode === 'count'"
                  name="recurrence.count"
                  :label="t('events.recurrence.count')"
                >
                  <UInput v-model.number="count" type="number" min="1" max="500" class="w-full" />
                </UFormField>
              </div>
            </template>
          </template>
        </section>
        <section class="flex flex-col gap-4" aria-labelledby="event-section-where">
          <h3
            id="event-section-where"
            class="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {{ t('events.sections.where') }}
          </h3>
          <UFormField name="location" :label="t('events.location')">
            <UInput v-model="state.location" class="w-full" maxlength="200" />
          </UFormField>
          <UFormField name="description" :label="t('events.description')">
            <UTextarea v-model="state.description" class="w-full" :rows="3" maxlength="2000" />
          </UFormField>
          <UFormField name="category" :label="t('events.category')">
            <USelect v-model="state.category" :items="categoryItems" class="w-full" />
          </UFormField>
        </section>
        <section class="flex flex-col gap-4" aria-labelledby="event-section-look">
          <h3
            id="event-section-look"
            class="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {{ t('events.sections.look') }}
          </h3>
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-highlighted">
              {{ t('events.color') }}
            </legend>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="h-8 rounded-full border border-accented px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :class="
                  state.color === null
                    ? 'border-inverted bg-inverted text-inverted'
                    : 'text-highlighted'
                "
                :aria-pressed="state.color === null"
                @click="state.color = null"
              >
                {{ t('events.colorDefault') }}
              </button>
              <button
                v-for="color in MEMBER_COLORS"
                :key="color"
                type="button"
                class="size-8 rounded-full ring-offset-2 ring-offset-(--ui-bg) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                :class="state.color === color ? 'ring-2 ring-inverted' : ''"
                :style="{ backgroundColor: color }"
                :aria-label="color"
                :aria-pressed="state.color === color"
                @click="state.color = color"
              />
            </div>
          </fieldset>
        </section>
        <section
          v-if="canSetPrivate"
          class="flex flex-col gap-4"
          aria-labelledby="event-section-privacy"
        >
          <h3
            id="event-section-privacy"
            class="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {{ t('events.sections.privacy') }}
          </h3>
          <UFormField name="private" :description="t('events.privateHint')">
            <USwitch
              v-model="state.private"
              :label="t('events.private')"
              :disabled="privacyLocked"
              data-testid="event-private-switch"
            />
          </UFormField>
        </section>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          class="max-sm:flex-1 max-sm:justify-center"
          :label="t('common.cancel')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="event-form-el"
          class="max-sm:flex-1 max-sm:justify-center"
          :loading="loading"
          :label="event ? t('common.save') : t('common.create')"
        />
      </div>
    </template>
  </UModal>
</template>
