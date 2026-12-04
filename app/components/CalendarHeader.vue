<script setup lang="ts">
/**
 * Cabecera común de las páginas de un calendario: migas, título, descripción, acciones y
 * pestañas de sección. En la vista principal las migas vuelven a la lista; en las secciones,
 * al calendario.
 */
const props = defineProps<{
  calendar: { id: string; name: string }
  title: string
  description?: string
  /** Página de sección (Turnos, Planes…): las migas llevan al calendario. */
  section?: boolean
  /** Migas a otra página de la sección (p. ej. del detalle de un plan a la lista). */
  backTo?: string
  backLabel?: string
}>()
const { t } = useI18n()
const color = useCalendarColor(() => props.calendar.id)
</script>

<template>
  <header class="mb-6">
    <NuxtLink
      v-if="!section"
      to="/calendars"
      class="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary lg:min-h-8"
    >
      <UIcon name="i-lucide-arrow-left" class="size-4" />
      {{ t('calendars.title') }}
    </NuxtLink>
    <NuxtLink
      v-else-if="backTo"
      :to="backTo"
      class="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary lg:min-h-8"
    >
      <UIcon name="i-lucide-arrow-left" class="size-4" />
      {{ backLabel }}
    </NuxtLink>
    <NuxtLink
      v-else
      :to="`/calendars/${calendar.id}`"
      :aria-label="`${t('calendar.backToCalendar')}: ${calendar.name}`"
      class="group inline-flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-primary lg:min-h-8"
    >
      <span
        class="inline-flex h-8 items-center gap-1.5 rounded-md border border-default bg-default px-2.5 text-[13px] font-medium text-highlighted transition-colors group-hover:bg-elevated"
      >
        <UIcon name="i-lucide-chevron-left" class="size-3.5 text-muted" aria-hidden="true" />
        <span class="size-2 rounded-full" :style="{ backgroundColor: color }" aria-hidden="true" />
        {{ calendar.name }}
      </span>
    </NuxtLink>

    <div class="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div class="min-w-0">
        <h1
          class="font-heading text-2xl leading-tight font-bold break-words text-highlighted sm:text-[1.75rem]"
        >
          {{ title }}
        </h1>
        <p v-if="description" class="mt-1 text-sm text-muted sm:text-[15px]">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>

    <CalendarTabs :calendar-id="calendar.id" class="mt-5" />
  </header>
</template>
