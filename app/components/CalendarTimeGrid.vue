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

const LANE_PX = 10
const bandLabel = (band: ShiftBand) => `${band.memberName}: ${band.templateName}`

const columns = computed(() =>
  props.days.map((day) => {
    const key = toDateParam(day)
    const bands = props.bands?.[key] ?? []
    const lanes = [...new Set(bands.filter((band) => !band.fullDay).map((band) => band.userId))]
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
            backgroundColor: `${band.color}59`,
            borderColor: band.color,
          },
        })),
      allDay: eventsOnDay(props.events, day).filter((event) => event.allDay),
      segments: layoutDay(props.events, day).map((segment) => ({
        ...segment,
        style: {
          top: `${(segment.startMinute / 60) * HOUR_PX}px`,
          height: `${Math.max(((segment.endMinute - segment.startMinute) / 60) * HOUR_PX, MIN_SEGMENT_PX)}px`,
          left: `calc(${lanes.length * LANE_PX + 2}px + (100% - ${lanes.length * LANE_PX + 4}px) * ${segment.column / segment.columns})`,
          width: `calc((100% - ${lanes.length * LANE_PX + 4}px) / ${segment.columns})`,
        },
      })),
    }
  }),
)

const hasAllDay = computed(() => columns.value.some((column) => column.allDay.length > 0))
const isWeek = computed(() => props.days.length > 1)
const nowTop = `${((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX}px`

const dayHeader = (day: Date) => ({
  name: new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(day).replace('.', ''),
  label: new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(day),
})

onMounted(() => {
  // Margen para que la etiqueta de las 07:00 no quede cortada por arriba.
  if (scroller.value) scroller.value.scrollTop = 7 * HOUR_PX - 12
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
  <div class="surface-card overflow-x-auto" data-testid="time-grid">
    <div :class="isWeek ? 'min-w-[42rem]' : ''">
      <div class="flex border-b border-default bg-muted">
        <div class="w-14 shrink-0" />
        <div
          v-for="column in columns"
          :key="column.key"
          class="min-w-0 flex-1 border-l border-default py-2 text-center"
        >
          <button
            type="button"
            class="relative inline-flex flex-col items-center gap-0.5 rounded-lg px-2 py-0.5 hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
            @click="$emit('select-day', column.day)"
          >
            <span class="text-[11px] font-medium tracking-wide text-muted uppercase">{{
              dayHeader(column.day).name
            }}</span>
            <span
              class="flex size-8 items-center justify-center rounded-full font-heading text-lg font-semibold tabular-nums"
              :class="isSameDay(column.day, now) ? 'bg-inverted text-inverted' : 'text-highlighted'"
              >{{ column.day.getDate() }}</span
            >
            <span class="sr-only">{{ dayHeader(column.day).label }}</span>
          </button>
          <div
            v-if="column.fullDayBands.length"
            class="mt-1 flex flex-wrap justify-center gap-0.5 px-0.5"
          >
            <ShiftPill v-for="band in column.fullDayBands" :key="band.key" :band="band" />
          </div>
        </div>
      </div>

      <div
        v-if="hasAllDay"
        class="flex border-b border-default bg-muted/60"
        data-testid="all-day-row"
      >
        <div class="w-14 shrink-0 p-1.5 text-[11px] leading-tight text-muted">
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
            variant="pill"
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
              class="pr-2 text-right text-[11px] text-muted tabular-nums"
              :style="{ height: `${HOUR_PX}px` }"
            >
              <span v-if="hour > 0" class="relative -top-2">{{ hourLabel(hour) }}</span>
            </div>
          </div>
          <div
            v-for="column in columns"
            :key="column.key"
            class="relative min-w-0 flex-1 border-l border-default"
            :class="{ 'cursor-pointer hover:bg-muted/40': canCreate }"
            :data-date="column.key"
            data-testid="time-column"
            @click="onColumnClick(column.day, $event)"
          >
            <div
              v-for="hour in hours"
              :key="hour"
              class="border-t border-default/70"
              :style="{ height: `${HOUR_PX}px` }"
            />
            <div
              v-for="item in column.laneBands"
              :key="item.band.key"
              class="pointer-events-none absolute flex justify-center rounded-sm border pt-0.5 text-[9px] leading-none font-bold text-highlighted"
              :class="item.band.continuation ? 'border-dashed opacity-60' : ''"
              :style="item.style"
              :title="bandLabel(item.band)"
              data-testid="shift-band"
              :data-code="item.band.code"
              :data-continuation="item.band.continuation"
            >
              <span aria-hidden="true">{{ item.band.code }}</span>
            </div>
            <div
              v-for="segment in column.segments"
              :key="segment.event.id"
              class="absolute min-w-0 px-px py-px"
              :style="segment.style"
            >
              <EventChip
                :event="segment.event"
                variant="block"
                show-time
                class="h-full"
                @select="$emit('select-event', $event)"
              />
            </div>
            <div
              v-if="isSameDay(column.day, now)"
              class="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-error"
              :style="{ top: nowTop }"
              aria-hidden="true"
            >
              <span class="absolute -top-[5px] -left-[5px] size-2 rounded-full bg-error" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
