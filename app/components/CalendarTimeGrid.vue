<script setup lang="ts">
import { isSameDay, startOfDay } from 'date-fns'
import type { EventDTO } from '~~/shared/types/api'
import { eventsOnDay, layoutDay, toDateParam } from '~~/shared/utils/calendar-view'
import type { ShiftBand } from '~~/shared/utils/shift-overlay'

const props = defineProps<{
  days: Date[]
  events: EventDTO[]
  canCreate?: boolean
  bands?: Record<string, ShiftBand[]>
}>()
const emit = defineEmits<{
  'select-day': [day: Date]
  'select-event': [event: EventDTO]
  create: [start: Date]
}>()
const { t, locale } = useI18n()

const HOUR_PX = 48
const MIN_SEGMENT_PX = 22
const now = new Date()
const scroller = ref<HTMLElement | null>(null)

const hours = Array.from({ length: 24 }, (_, hour) => hour)
const hourLabel = (hour: number) =>
  new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }).format(
    new Date(2000, 0, 1, hour),
  )

const LANE_PX = 6
const bandLabel = (band: ShiftBand) => `${band.memberName}: ${band.templateName}`

const columns = computed(() =>
  props.days.map((day) => {
    const key = toDateParam(day)
    const bands = props.bands?.[key] ?? []
    const lanes = [...new Set(bands.map((band) => band.userId))]
    return {
      day,
      key,
      fullDayBands: bands.filter((band) => band.fullDay),
      laneBands: bands
        .filter((band) => !band.fullDay)
        .map((band) => ({
          band,
          style: {
            top: `${(band.startMinute / 60) * HOUR_PX}px`,
            height: `${((band.endMinute - band.startMinute) / 60) * HOUR_PX}px`,
            left: `${lanes.indexOf(band.userId) * LANE_PX}px`,
            width: `${LANE_PX}px`,
            backgroundColor: `${band.color}88`,
          },
        })),
      allDay: eventsOnDay(props.events, day).filter((event) => event.allDay),
      segments: layoutDay(props.events, day).map((segment) => ({
        ...segment,
        style: {
          top: `${(segment.startMinute / 60) * HOUR_PX}px`,
          height: `${Math.max(((segment.endMinute - segment.startMinute) / 60) * HOUR_PX, MIN_SEGMENT_PX)}px`,
          left: `${(segment.column / segment.columns) * 100}%`,
          width: `${100 / segment.columns}%`,
        },
      })),
    }
  }),
)

const hasAllDay = computed(() => columns.value.some((column) => column.allDay.length > 0))
const isWeek = computed(() => props.days.length > 1)
const nowTop = `${((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX}px`

const dayHeader = (day: Date) => ({
  name: new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(day),
  label: new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(day),
})

onMounted(() => {
  if (scroller.value) scroller.value.scrollTop = 7 * HOUR_PX
})

function onColumnClick(day: Date, clickEvent: MouseEvent) {
  if (!props.canCreate) return
  const rect = (clickEvent.currentTarget as HTMLElement).getBoundingClientRect()
  const minutes = Math.floor((((clickEvent.clientY - rect.top) / HOUR_PX) * 60) / 30) * 30
  const start = startOfDay(day)
  start.setMinutes(minutes)
  emit('create', start)
}
</script>

<template>
  <div class="overflow-x-auto rounded-lg border border-default" data-testid="time-grid">
    <div :class="isWeek ? 'min-w-[42rem]' : ''">
      <div class="flex border-b border-default bg-elevated">
        <div class="w-14 shrink-0" />
        <div
          v-for="column in columns"
          :key="column.key"
          class="min-w-0 flex-1 border-l border-default py-1.5 text-center"
        >
          <button
            type="button"
            class="rounded px-2 text-sm hover:bg-accented focus-visible:outline-2 focus-visible:outline-primary"
            :class="isSameDay(column.day, now) ? 'font-semibold text-primary' : 'text-highlighted'"
            :aria-label="dayHeader(column.day).label"
            @click="$emit('select-day', column.day)"
          >
            <span class="block text-xs capitalize text-muted">{{
              dayHeader(column.day).name
            }}</span>
            {{ column.day.getDate() }}
          </button>
          <div
            v-if="column.fullDayBands.length"
            class="mt-0.5 flex flex-wrap justify-center gap-0.5 px-0.5"
          >
            <span
              v-for="band in column.fullDayBands"
              :key="band.key"
              class="rounded px-1 text-[10px] font-semibold leading-4 text-highlighted"
              :style="{
                backgroundColor: `${band.color}55`,
                borderLeft: `3px solid ${band.memberColor}`,
              }"
              :title="bandLabel(band)"
              :aria-label="bandLabel(band)"
              data-testid="shift-band"
              :data-code="band.code"
              >{{ band.code }}</span
            >
          </div>
        </div>
      </div>

      <div v-if="hasAllDay" class="flex border-b border-default" data-testid="all-day-row">
        <div class="w-14 shrink-0 p-1 text-[0.65rem] leading-tight text-muted">
          {{ t('events.allDayLabel') }}
        </div>
        <div
          v-for="column in columns"
          :key="column.key"
          class="flex min-w-0 flex-1 flex-col gap-0.5 border-l border-default p-0.5"
        >
          <EventChip
            v-for="event in column.allDay"
            :key="event.id"
            :event="event"
            @select="$emit('select-event', $event)"
          />
        </div>
      </div>

      <div ref="scroller" class="max-h-[65dvh] overflow-y-auto">
        <div class="relative flex" :style="{ height: `${24 * HOUR_PX}px` }">
          <div class="w-14 shrink-0">
            <div
              v-for="hour in hours"
              :key="hour"
              class="pr-1 text-right text-[0.65rem] text-muted"
              :style="{ height: `${HOUR_PX}px` }"
            >
              <span v-if="hour > 0" class="relative -top-2">{{ hourLabel(hour) }}</span>
            </div>
          </div>
          <div
            v-for="column in columns"
            :key="column.key"
            class="relative min-w-0 flex-1 border-l border-default"
            :class="{ 'cursor-pointer': canCreate }"
            :data-date="column.key"
            data-testid="time-column"
            @click="onColumnClick(column.day, $event)"
          >
            <div
              v-for="hour in hours"
              :key="hour"
              class="border-t border-default/60"
              :style="{ height: `${HOUR_PX}px` }"
            />
            <div
              v-for="item in column.laneBands"
              :key="item.band.key"
              class="pointer-events-none absolute"
              :class="item.band.continuation ? 'opacity-60' : ''"
              :style="item.style"
              :title="bandLabel(item.band)"
              data-testid="shift-band"
              :data-code="item.band.code"
              :data-continuation="item.band.continuation"
            />
            <div
              v-for="segment in column.segments"
              :key="segment.event.id"
              class="absolute min-w-0 px-px"
              :style="segment.style"
            >
              <EventChip
                :event="segment.event"
                show-time
                class="h-full !items-start !py-0.5"
                @select="$emit('select-event', $event)"
              />
            </div>
            <div
              v-if="isSameDay(column.day, now)"
              class="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-error"
              :style="{ top: nowTop }"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
