<script setup lang="ts">
import type { EventDTO } from '~~/shared/types/api'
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
    <ol v-else class="flex flex-col gap-4">
      <li v-for="group in groups" :key="group.key" data-testid="agenda-day">
        <h2 class="mb-2 text-sm font-medium capitalize text-highlighted">
          {{ heading(group.day) }}
        </h2>
        <ul class="flex flex-col gap-2">
          <li v-for="event in group.events" :key="event.id">
            <button
              type="button"
              class="flex w-full min-w-0 items-start gap-3 rounded-lg border border-default p-3 text-left hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
              data-testid="agenda-event"
              @click="$emit('select-event', event)"
            >
              <span
                class="mt-1 size-3 shrink-0 rounded-full"
                :style="{ backgroundColor: event.color }"
                aria-hidden="true"
              />
              <span class="min-w-0">
                <span class="flex items-center gap-1.5">
                  <UIcon
                    v-if="event.private"
                    name="i-lucide-lock"
                    class="size-3.5 shrink-0 text-muted"
                    :aria-label="t('events.privateIcon')"
                  />
                  <span
                    class="block truncate font-medium text-highlighted"
                    :class="{ italic: event.masked }"
                    >{{ eventTitle(event, t) }}</span
                  >
                </span>
                <span class="block text-sm text-muted">{{ timeLabel(event) }}</span>
                <span v-if="event.location" class="block truncate text-sm text-muted">
                  {{ event.location }}
                </span>
              </span>
            </button>
          </li>
        </ul>
      </li>
    </ol>
  </div>
</template>
