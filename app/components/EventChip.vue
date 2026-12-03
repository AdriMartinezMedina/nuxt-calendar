<script setup lang="ts">
import type { EventDTO } from '~~/shared/types/api'

const props = defineProps<{ event: EventDTO; showTime?: boolean }>()
defineEmits<{ select: [event: EventDTO] }>()
const { t, locale } = useI18n()

const time = computed(() =>
  props.showTime && !props.event.allDay ? formatTime(props.event.startsAt, locale.value) : '',
)
const title = computed(() => eventTitle(props.event, t))
</script>

<template>
  <button
    type="button"
    class="flex w-full min-w-0 items-center gap-1.5 rounded border-l-4 bg-elevated px-1.5 py-0.5 text-left text-xs hover:bg-accented focus-visible:outline-2 focus-visible:outline-primary"
    :style="{ borderLeftColor: event.color }"
    :aria-label="`${title}${time ? `, ${time}` : ''}`"
    data-testid="event-chip"
    @click.stop="$emit('select', event)"
  >
    <span v-if="time" class="shrink-0 text-muted">{{ time }}</span>
    <UIcon
      v-if="event.private"
      name="i-lucide-lock"
      class="size-3 shrink-0 text-muted"
      :aria-label="t('events.privateIcon')"
      data-testid="event-private-icon"
    />
    <span class="truncate font-medium text-highlighted" :class="{ italic: event.masked }">{{
      title
    }}</span>
    <span v-if="event.allDay" class="sr-only">{{ t('events.allDayLabel') }}</span>
  </button>
</template>
