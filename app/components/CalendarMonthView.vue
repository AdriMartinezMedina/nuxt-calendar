<script setup lang="ts">
import { isSameDay, isSameMonth } from 'date-fns'
import type { EventDTO } from '~~/shared/types/api'
import { eventsOnDay, toDateParam } from '~~/shared/utils/calendar-view'
import type { ShiftBand } from '~~/shared/utils/shift-overlay'

const props = defineProps<{
  days: Date[]
  anchor: Date
  events: EventDTO[]
  bands?: Record<string, ShiftBand[]>
}>()
defineEmits<{ 'select-day': [day: Date]; 'select-event': [event: EventDTO] }>()
const { t, locale } = useI18n()

const MAX_VISIBLE = 3
const today = new Date()

const weekdays = computed(() =>
  props.days.slice(0, 7).map((day) => ({
    short: new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(day),
    narrow: new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' }).format(day),
  })),
)

const cells = computed(() =>
  props.days.map((day) => ({
    day,
    key: toDateParam(day),
    events: eventsOnDay(props.events, day),
    bands: props.bands?.[toDateParam(day)] ?? [],
  })),
)

const bandLabel = (band: ShiftBand) => `${band.memberName}: ${band.templateName}`

const dayLabel = (day: Date) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(day)
</script>

<template>
  <div class="overflow-hidden rounded-lg border border-default" data-testid="month-view">
    <div
      class="grid grid-cols-7 border-b border-default bg-elevated text-center text-xs text-muted"
    >
      <div v-for="(name, index) in weekdays" :key="index" class="py-2">
        <span class="sm:hidden">{{ name.narrow }}</span>
        <span class="hidden sm:inline">{{ name.short }}</span>
      </div>
    </div>
    <div class="grid grid-cols-7">
      <div
        v-for="cell in cells"
        :key="cell.key"
        class="min-h-16 min-w-0 border-b border-r border-default p-1 sm:min-h-28"
        :class="{ 'bg-elevated/50': !isSameMonth(cell.day, anchor) }"
        :data-date="cell.key"
        data-testid="day-cell"
      >
        <button
          type="button"
          class="mx-auto flex size-7 items-center justify-center rounded-full text-sm hover:bg-accented focus-visible:outline-2 focus-visible:outline-primary sm:mx-0"
          :class="
            isSameDay(cell.day, today)
              ? 'bg-primary font-semibold text-inverted hover:bg-primary'
              : isSameMonth(cell.day, anchor)
                ? 'text-highlighted'
                : 'text-dimmed'
          "
          :aria-label="dayLabel(cell.day)"
          @click="$emit('select-day', cell.day)"
        >
          {{ cell.day.getDate() }}
        </button>

        <div class="mt-1 hidden flex-col gap-0.5 sm:flex">
          <EventChip
            v-for="event in cell.events.slice(0, MAX_VISIBLE)"
            :key="event.id"
            :event="event"
            show-time
            @select="$emit('select-event', $event)"
          />
          <button
            v-if="cell.events.length > MAX_VISIBLE"
            type="button"
            class="rounded px-1 text-left text-xs text-muted hover:text-highlighted"
            @click="$emit('select-day', cell.day)"
          >
            {{ t('views.more', { count: cell.events.length - MAX_VISIBLE }) }}
          </button>
        </div>

        <div class="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden" aria-hidden="true">
          <span
            v-for="event in cell.events.slice(0, MAX_VISIBLE)"
            :key="event.id"
            class="size-1.5 rounded-full"
            :style="{ backgroundColor: event.color }"
            data-testid="event-dot"
          />
        </div>

        <div v-if="cell.bands.length" class="mt-1 flex flex-wrap gap-0.5" data-testid="shift-bands">
          <span
            v-for="band in cell.bands"
            :key="band.key"
            class="h-1 min-w-2 flex-1 rounded-sm sm:h-auto sm:flex-none sm:px-1 sm:text-[10px] sm:font-semibold sm:leading-4"
            :class="band.continuation ? 'opacity-50' : ''"
            :style="{
              backgroundColor: `${band.color}55`,
              borderLeft: `3px solid ${band.memberColor}`,
            }"
            :title="bandLabel(band)"
            :aria-label="bandLabel(band)"
            data-testid="shift-band"
            :data-code="band.code"
          >
            <span class="hidden sm:inline">{{ band.continuation ? '↳' : '' }}{{ band.code }}</span>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
