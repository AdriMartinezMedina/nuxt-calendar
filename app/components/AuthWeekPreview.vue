<script setup lang="ts">
/**
 * Semana ilustrativa del panel de acceso (decorativa): turnos de Luis, planes de Ana y los
 * días en que coinciden libres. Horizontal en escritorio y vertical en tablet.
 */
const { t } = useI18n()

const SHIFT = {
  M: { label: 'M', hours: '06–14', color: '#f59e0b' },
  T: { label: 'T', hours: '14–22', color: '#3b82f6' },
  N: { label: 'N', hours: '22–06', color: '#8b5cf6' },
  L: { label: 'L', hours: '', color: '#10b981' },
} as const

const DAYS = [
  { name: 'L', day: 30, shift: SHIFT.T, plan: null, free: false },
  { name: 'M', day: 1, shift: SHIFT.N, plan: null, free: false },
  { name: 'X', day: 2, shift: SHIFT.N, plan: null, free: false },
  { name: 'J', day: 3, shift: SHIFT.L, plan: null, free: true },
  { name: 'V', day: 4, shift: SHIFT.L, plan: null, free: true, today: true },
  { name: 'S', day: 5, shift: SHIFT.M, plan: 'Yoga 19:00', free: false },
  { name: 'D', day: 6, shift: SHIFT.M, plan: 'Cena 21:00', free: false },
]
</script>

<template>
  <div
    role="img"
    :aria-label="t('auth.panel.week')"
    class="rounded-xl border border-stone-700 bg-stone-800/80 p-4 text-stone-100"
  >
    <!-- Escritorio: rejilla de 7 columnas -->
    <div class="hidden grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] gap-1.5 text-xs lg:grid">
      <span />
      <span
        v-for="item in DAYS"
        :key="`h${item.day}`"
        class="flex flex-col items-center gap-1 pb-1 text-stone-400"
      >
        {{ item.name }}
        <span
          class="flex size-6 items-center justify-center rounded-full font-semibold tabular-nums"
          :class="item.today ? 'bg-stone-50 text-stone-900' : 'text-stone-100'"
          >{{ item.day }}</span
        >
      </span>

      <span class="self-center text-stone-400">Luis</span>
      <span
        v-for="item in DAYS"
        :key="`s${item.day}`"
        class="flex h-9 flex-col items-center justify-center rounded-md border text-[11px] leading-tight font-semibold"
        :style="{ backgroundColor: `${item.shift.color}3d`, borderColor: item.shift.color }"
      >
        {{ item.shift.label }}
        <span v-if="item.shift.hours" class="font-normal text-stone-300 tabular-nums">{{
          item.shift.hours
        }}</span>
      </span>

      <span class="self-center text-stone-400">Ana</span>
      <span
        v-for="item in DAYS"
        :key="`p${item.day}`"
        class="flex h-9 items-center justify-center rounded-md text-center text-[10px] leading-tight"
        :class="item.plan ? 'bg-red-500/25 text-stone-100 ring-1 ring-red-400/70 ring-inset' : ''"
      >
        {{ item.plan }}
      </span>

      <span class="self-center text-stone-400">{{ t('auth.panel.free') }}</span>
      <span
        v-for="item in DAYS"
        :key="`f${item.day}`"
        class="flex h-8 items-center justify-center rounded-md"
        :class="item.free ? 'border border-dashed border-emerald-400 text-emerald-300' : ''"
      >
        <UIcon v-if="item.free" name="i-lucide-check" class="size-4" />
      </span>
    </div>

    <!-- Tablet: una fila por día -->
    <ul class="flex flex-col gap-1.5 text-xs lg:hidden">
      <li v-for="item in DAYS" :key="`r${item.day}`" class="flex items-center gap-2">
        <span
          class="flex size-7 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums"
          :class="item.today ? 'bg-stone-50 text-stone-900' : 'text-stone-300'"
          >{{ item.day }}</span
        >
        <span
          class="flex h-7 w-20 shrink-0 items-center justify-center gap-1 rounded-md border font-semibold"
          :style="{ backgroundColor: `${item.shift.color}3d`, borderColor: item.shift.color }"
        >
          {{ item.shift.label }}
          <span v-if="item.shift.hours" class="font-normal text-stone-300 tabular-nums">{{
            item.shift.hours
          }}</span>
        </span>
        <span
          v-if="item.free"
          class="flex h-7 items-center gap-1 rounded-md border border-dashed border-emerald-400 px-2 text-emerald-300"
        >
          <UIcon name="i-lucide-check" class="size-3.5" />{{ t('auth.panel.free') }}
        </span>
        <span v-else-if="item.plan" class="truncate text-stone-200">{{ item.plan }}</span>
      </li>
    </ul>
  </div>
</template>
