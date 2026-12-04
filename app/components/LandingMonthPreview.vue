<script setup lang="ts">
/**
 * Vista previa decorativa de la portada: diciembre con los eventos de Ana y los turnos de Luis,
 * dibujada con los mismos patrones que la rejilla real (punto + hora + título, píldoras de turno).
 */
const { t } = useI18n()

const ANA = '#ef4444'
const LUIS = '#3b82f6'
const SHIFTS = {
  M: '#f59e0b',
  T: '#3b82f6',
  N: '#8b5cf6',
  L: '#10b981',
} as const
type Code = keyof typeof SHIFTS
const CYCLE: Code[] = ['T', 'N', 'N', 'L', 'L', 'M', 'M', 'T']

const EVENTS: Record<number, { time?: string; title: string; color: string }[]> = {
  5: [{ time: '19:00', title: 'Yoga', color: ANA }],
  6: [{ time: '21:00', title: 'Cena', color: ANA }],
  7: [{ time: '17:00', title: 'Regalo', color: ANA }],
  8: [{ time: '10:00', title: 'Coche', color: LUIS }],
  12: [{ time: '19:00', title: 'Yoga', color: ANA }],
  16: [{ title: 'Escapada', color: LUIS }],
  17: [{ title: 'Escapada', color: LUIS }],
  18: [{ title: 'Escapada', color: LUIS }],
  19: [{ time: '19:00', title: 'Yoga', color: ANA }],
}

// 30 nov – 3 ene: 5 semanas que empiezan en lunes
const cells = Array.from({ length: 35 }, (_, index) => {
  const day = index === 0 ? 30 : index <= 31 ? index : index - 31
  const inMonth = index >= 1 && index <= 31
  return {
    key: index,
    day,
    inMonth,
    today: inMonth && day === 4,
    events: inMonth ? (EVENTS[day] ?? []) : [],
    shift: CYCLE[index % CYCLE.length]!,
  }
})
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const upcoming = [
  { label: 'sáb 5', time: '19:00', title: 'Yoga', color: ANA },
  { label: 'dom 6', time: '21:00', title: 'Cena con amigos', color: ANA },
  { label: 'mar 8', time: '10:00', title: 'Revisión del coche', color: LUIS },
]
</script>

<template>
  <div
    role="img"
    :aria-label="t('home.preview')"
    class="surface-card overflow-hidden shadow-[0_8px_24px_rgb(28_25_23/0.12)] dark:shadow-none"
  >
    <div class="flex items-center gap-3 border-b border-default p-4 sm:p-5">
      <span
        class="inline-flex items-center gap-1.5 rounded-md border border-default px-2 py-1 text-xs font-medium text-highlighted"
      >
        <span class="size-2 rounded-full" :style="{ backgroundColor: ANA }" />Casa
      </span>
      <span class="font-heading text-lg font-semibold text-highlighted">Diciembre de 2026</span>
      <span class="ml-auto flex -space-x-2">
        <MemberAvatar name="Ana" :color="ANA" class="ring-2 ring-(--ui-bg)" />
        <MemberAvatar name="Luis" :color="LUIS" class="ring-2 ring-(--ui-bg)" />
      </span>
    </div>
    <div class="grid grid-cols-7 bg-muted text-center text-[11px] font-medium text-muted">
      <span v-for="name in WEEKDAYS" :key="name" class="py-1.5">{{ name }}</span>
    </div>
    <div class="grid grid-cols-7 border-t border-default">
      <div
        v-for="cell in cells"
        :key="cell.key"
        class="flex min-h-11 min-w-0 flex-col gap-0.5 border-r border-b border-default p-1 sm:min-h-[4.6rem]"
        :class="cell.inMonth ? '' : 'bg-muted'"
      >
        <span
          class="flex size-5 items-center justify-center rounded-full text-[11px] tabular-nums max-sm:mx-auto"
          :class="
            cell.today
              ? 'bg-inverted font-semibold text-inverted'
              : cell.inMonth
                ? 'text-highlighted'
                : 'text-dimmed'
          "
          >{{ cell.day }}</span
        >
        <template v-for="event in cell.events" :key="event.title">
          <span
            v-if="event.time"
            class="hidden min-w-0 items-center gap-1 text-[10px] leading-4 sm:flex"
          >
            <span
              class="size-1.5 shrink-0 rounded-full"
              :style="{ backgroundColor: event.color }"
            />
            <span class="truncate font-medium text-highlighted">{{ event.title }}</span>
          </span>
          <span
            v-else
            class="hidden truncate rounded px-1 text-[10px] leading-4 font-medium text-highlighted sm:block"
            :style="{ backgroundColor: `${event.color}29` }"
            >{{ event.title }}</span
          >
        </template>
        <span class="mx-auto flex gap-0.5 sm:hidden">
          <span
            v-for="event in cell.events"
            :key="event.title"
            class="size-1.5 rounded-full"
            :style="{ backgroundColor: event.color }"
          />
        </span>
        <span
          class="mt-auto flex h-4 items-center justify-center rounded border text-[10px] font-semibold text-highlighted max-sm:h-1 max-sm:border-0 sm:self-start sm:px-1"
          :class="cell.inMonth ? '' : 'opacity-50'"
          :style="{ backgroundColor: `${SHIFTS[cell.shift]}38`, borderColor: SHIFTS[cell.shift] }"
        >
          <span class="max-sm:hidden">{{ cell.shift }}</span>
        </span>
      </div>
    </div>
    <ul class="divide-y divide-default sm:hidden">
      <li
        v-for="item in upcoming"
        :key="item.title"
        class="flex items-center gap-3 px-4 py-2.5 text-sm"
      >
        <span class="w-12 text-xs text-muted">{{ item.label }}</span>
        <span class="size-2 rounded-full" :style="{ backgroundColor: item.color }" />
        <span class="font-medium text-highlighted">{{ item.title }}</span>
        <span class="ml-auto text-xs text-muted tabular-nums">{{ item.time }}</span>
      </li>
    </ul>
  </div>
</template>
