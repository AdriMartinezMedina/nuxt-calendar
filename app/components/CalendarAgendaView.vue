<script setup lang="ts">
import type { EventDTO } from '~~/shared/types/api'
import { isSameDay } from 'date-fns'
import { eventSpan, eventsOnDay, toDateParam } from '~~/shared/utils/calendar-view'

const props = defineProps<{ days: Date[]; events: EventDTO[] }>()
defineEmits<{ 'select-event': [event: EventDTO] }>()
const { t, locale } = useI18n()

const groups = computed(() =>
  props.days
    .map((day) => ({ day, key: toDateParam(day), events: eventsOnDay(props.events, day) }))
    .filter((group) => group.events.length > 0),
)

const heading = (day: Date) =>
  new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long' }).format(
    day,
  )
const weekday = (day: Date) =>
  new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(day).replace('.', '')
const month = (day: Date) =>
  new Intl.DateTimeFormat(locale.value, { month: 'short' }).format(day).replace('.', '')
const today = new Date()

function timeLabel(event: EventDTO) {
  if (event.allDay) return t('events.allDayLabel')
  const { start, end } = eventSpan(event)
  const fmt = new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' })
  return `${fmt.format(start)} – ${fmt.format(end)}`
}
</script>

<template>
  <div data-testid="agenda-view">
    <AppEmptyState
      v-if="groups.length === 0"
      icon="i-lucide-calendar-x"
      :title="t(days.length === 1 ? 'views.emptyDay' : 'views.emptyAgenda')"
    />
    <ol v-else class="surface-card divide-y divide-default overflow-hidden">
      <li
        v-for="group in groups"
        :key="group.key"
        class="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-3 px-3 py-3 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-4 sm:px-5 sm:py-4"
        :class="{ 'bg-muted/60': isSameDay(group.day, today) }"
        data-testid="agenda-day"
      >
        <h2 class="flex flex-col items-center text-center sm:items-start sm:text-left">
          <span class="sr-only">{{ heading(group.day) }}</span>
          <span
            class="font-heading text-[1.625rem] leading-none font-bold tabular-nums sm:text-[2rem]"
            :class="
              isSameDay(group.day, today)
                ? 'rounded-lg bg-inverted px-1.5 py-1 text-inverted'
                : 'text-highlighted'
            "
            aria-hidden="true"
            >{{ group.day.getDate() }}</span
          >
          <span
            class="mt-1 text-[11px] font-medium tracking-wide whitespace-nowrap text-muted uppercase"
            aria-hidden="true"
            >{{ weekday(group.day) }} · {{ month(group.day) }}</span
          >
        </h2>
        <ul class="flex flex-col gap-1">
          <li v-for="event in group.events" :key="event.id">
            <button
              type="button"
              class="flex min-h-12 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary sm:px-3"
              data-testid="agenda-event"
              @click="$emit('select-event', event)"
            >
              <span
                class="hidden w-28 shrink-0 text-sm font-medium text-default tabular-nums sm:block"
                >{{ timeLabel(event) }}</span
              >
              <span
                class="size-2 shrink-0 rounded-full"
                :style="{ backgroundColor: event.color }"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-1.5">
                  <UIcon
                    v-if="event.private"
                    name="i-lucide-lock"
                    class="size-3.5 shrink-0 text-muted"
                    :aria-label="t('events.privateIcon')"
                  />
                  <span
                    class="block truncate text-[15px] font-medium text-highlighted"
                    :class="{ italic: event.masked }"
                    >{{ eventTitle(event, t) }}</span
                  >
                </span>
                <span class="block truncate text-[13px] text-muted tabular-nums">
                  <span class="sm:hidden">{{ timeLabel(event) }}</span>
                  <template v-if="event.location">
                    <span class="sm:hidden"> · </span>
                    <UIcon
                      name="i-lucide-map-pin"
                      class="hidden size-3.5 align-[-2px] sm:inline-block"
                    />
                    {{ event.location }}
                  </template>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </li>
    </ol>
  </div>
</template>
