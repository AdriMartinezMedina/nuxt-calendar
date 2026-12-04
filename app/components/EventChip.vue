<script setup lang="ts">
import type { EventDTO } from '~~/shared/types/api'

/**
 * Evento en las rejillas.
 * - `dot` (mes, con hora): punto de color + hora + título, sin fondo.
 * - `pill` (mes, todo el día): píldora rellena del color.
 * - `block` (semana y día): bloque relleno con barra de color a la izquierda.
 */
const props = withDefaults(
  defineProps<{ event: EventDTO; showTime?: boolean; variant?: 'dot' | 'pill' | 'block' }>(),
  { showTime: false, variant: 'dot' },
)
defineEmits<{ select: [event: EventDTO] }>()
const { t, locale } = useI18n()

const time = computed(() =>
  props.showTime && !props.event.allDay ? formatTime(props.event.startsAt, locale.value) : '',
)
const title = computed(() => eventTitle(props.event, t))
const style = computed(() => {
  if (props.variant === 'dot') return undefined
  if (props.variant === 'pill') return { backgroundColor: `${props.event.color}33` }
  return {
    backgroundColor: `${props.event.color}33`,
    boxShadow: `inset 3px 0 0 ${props.event.color}`,
  }
})
</script>

<template>
  <button
    type="button"
    class="flex w-full min-w-0 items-center gap-1.5 text-left text-xs leading-4 focus-visible:outline-2 focus-visible:outline-primary"
    :class="{
      'rounded px-1 py-0.5 hover:bg-elevated': variant === 'dot',
      'rounded-md px-1.5 py-0.5 font-medium hover:brightness-95 dark:hover:brightness-125':
        variant === 'pill',
      'flex-wrap content-start overflow-hidden rounded-md py-1 pr-1 pl-2 hover:brightness-95 dark:hover:brightness-125':
        variant === 'block',
    }"
    :style="style"
    :aria-label="`${title}${time ? `, ${time}` : ''}`"
    data-testid="event-chip"
    @click.stop="$emit('select', event)"
  >
    <span
      v-if="variant === 'dot'"
      class="size-2 shrink-0 rounded-full"
      :style="{ backgroundColor: event.color }"
      aria-hidden="true"
    />
    <span v-if="time" class="shrink-0 text-muted tabular-nums">{{ time }}</span>
    <UIcon
      v-if="event.private"
      name="i-lucide-lock"
      class="size-3 shrink-0 text-muted"
      :aria-label="t('events.privateIcon')"
      data-testid="event-private-icon"
    />
    <span
      class="min-w-0 truncate font-medium text-highlighted"
      :class="{ italic: event.masked, 'basis-full': variant === 'block' && time }"
      >{{ title }}</span
    >
    <span v-if="event.allDay" class="sr-only">{{ t('events.allDayLabel') }}</span>
  </button>
</template>
