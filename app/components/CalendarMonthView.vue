<script setup lang="ts">
import { isSameDay, isSameMonth } from 'date-fns'
import type { EventDTO } from '~~/shared/types/api'
import { eventSpan, eventsOnDay, toDateParam } from '~~/shared/utils/calendar-view'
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
    short: new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(day).replace('.', ''),
    narrow: new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' }).format(day),
  })),
)

const cells = computed(() =>
  props.days.map((day) => {
    const events = eventsOnDay(props.events, day)
    return {
      day,
      key: toDateParam(day),
      // Los de día completo van primero, como en la vista semanal.
      events: [...events.filter((e) => e.allDay), ...events.filter((e) => !e.allDay)],
      bands: props.bands?.[toDateParam(day)] ?? [],
    }
  }),
)

const dayLabel = (day: Date) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(day)

// Móvil: lista de los eventos del mes bajo la rejilla, agrupada por día.
const upcoming = computed(() =>
  cells.value
    .filter((cell) => isSameMonth(cell.day, props.anchor) && cell.events.length > 0)
    .map((cell) => ({
      ...cell,
      label: capitalizeFirst(
        new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric' }).format(cell.day),
      ),
    })),
)

function timeLabel(event: EventDTO) {
  if (event.allDay) return t('events.allDayLabel')
  const { start, end } = eventSpan(event)
  const fmt = new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' })
  return `${fmt.format(start)} – ${fmt.format(end)}`
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="surface-card overflow-hidden" data-testid="month-view">
      <div
        class="grid grid-cols-7 border-b border-default bg-muted text-center text-xs font-medium tracking-wide text-muted uppercase"
      >
        <div v-for="(name, index) in weekdays" :key="index" class="py-2">
          <span class="sm:hidden">{{ name.narrow }}</span>
          <span class="hidden sm:inline">{{ name.short }}</span>
        </div>
      </div>
      <div class="grid grid-cols-7">
        <div
          v-for="(cell, index) in cells"
          :key="cell.key"
          class="flex min-h-14 min-w-0 cursor-pointer flex-col border-b border-default p-1 transition-colors sm:min-h-28 sm:p-1.5 sm:hover:bg-elevated/60 lg:min-h-32"
          :class="[
            isSameMonth(cell.day, anchor) ? '' : 'bg-muted',
            (index + 1) % 7 === 0 ? '' : 'border-r',
            index >= cells.length - 7 ? 'border-b-0' : '',
          ]"
          :data-date="cell.key"
          data-testid="day-cell"
          @click="$emit('select-day', cell.day)"
        >
          <button
            type="button"
            class="relative mx-auto flex size-8 items-center justify-center rounded-full text-sm tabular-nums before:absolute before:-inset-1.5 before:content-[''] sm:before:hidden hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary sm:mx-0 sm:size-7"
            :class="
              isSameDay(cell.day, today)
                ? 'bg-inverted font-semibold text-inverted hover:bg-inverted'
                : isSameMonth(cell.day, anchor)
                  ? 'font-medium text-highlighted'
                  : 'text-muted'
            "
            :aria-label="dayLabel(cell.day)"
            @click.stop="$emit('select-day', cell.day)"
          >
            {{ cell.day.getDate() }}
          </button>

          <div class="mt-1 hidden flex-col gap-0.5 sm:flex">
            <EventChip
              v-for="event in cell.events.slice(0, MAX_VISIBLE)"
              :key="event.id"
              :event="event"
              :variant="event.allDay ? 'pill' : 'dot'"
              show-time
              @select="$emit('select-event', $event)"
            />
            <button
              v-if="cell.events.length > MAX_VISIBLE"
              type="button"
              class="rounded px-1 text-left text-xs font-medium text-muted hover:text-highlighted"
              @click.stop="$emit('select-day', cell.day)"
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

          <div
            v-if="cell.bands.length"
            class="mt-auto flex flex-wrap gap-0.5 pt-1"
            data-testid="shift-bands"
          >
            <ShiftPill
              v-for="band in cell.bands"
              :key="band.key"
              :band="band"
              :show-name="cell.bands.length === 1"
              bar-on-mobile
            />
          </div>
        </div>
      </div>
    </div>

    <section class="surface-card overflow-hidden sm:hidden" :aria-label="t('views.upcoming')">
      <h2
        class="border-b border-default px-4 py-3 font-heading text-base font-semibold text-highlighted"
      >
        {{ t('views.upcoming') }}
      </h2>
      <p v-if="upcoming.length === 0" class="px-4 py-6 text-center text-sm text-muted">
        {{ t('views.emptyMonth') }}
      </p>
      <div v-for="group in upcoming" :key="group.key">
        <h3 class="bg-muted px-4 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
          {{ group.label }}
        </h3>
        <ul class="divide-y divide-default">
          <li v-for="event in group.events" :key="event.id">
            <button
              type="button"
              class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              data-testid="upcoming-event"
              @click="$emit('select-event', event)"
            >
              <span
                class="size-2 shrink-0 rounded-full"
                :style="{ backgroundColor: event.color }"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1">
                <span
                  class="block truncate text-[15px] font-medium text-highlighted"
                  :class="{ italic: event.masked }"
                  >{{ eventTitle(event, t) }}</span
                >
                <span class="block truncate text-[13px] text-muted tabular-nums">
                  {{ timeLabel(event)
                  }}<template v-if="event.location"> · {{ event.location }}</template>
                </span>
              </span>
              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-muted" />
            </button>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
