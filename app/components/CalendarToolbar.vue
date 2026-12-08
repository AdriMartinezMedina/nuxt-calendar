<script setup lang="ts">
import { VIEW_MODES, type ViewMode } from '~~/shared/utils/calendar-view'
import { EVENT_COLOR_MODES } from '~~/shared/constants'
import type { EventColorMode, MemberDTO } from '~~/shared/types/api'

const props = defineProps<{
  title: string
  view: ViewMode
  members: MemberDTO[]
  member: string
  showShifts: boolean
  colorMode: EventColorMode
}>()
const emit = defineEmits<{
  previous: []
  next: []
  today: []
  'update:view': [view: ViewMode]
  'update:member': [member: string]
  'update:showShifts': [value: boolean]
  'update:colorMode': [mode: EventColorMode]
}>()
const { t } = useI18n()
const { user } = useUserSession()

const COLOR_MODE_ICONS = {
  event: 'i-lucide-paintbrush',
  member: 'i-lucide-users',
  category: 'i-lucide-tag',
} as const
const colorItems = computed(() => [
  [{ label: t('colors.colorBy'), type: 'label' as const }],
  EVENT_COLOR_MODES.map((mode) => ({
    label: t(`colors.modes.${mode}`),
    icon: props.colorMode === mode ? 'i-lucide-check' : COLOR_MODE_ICONS[mode],
    onSelect: () => emit('update:colorMode', mode),
  })),
])

const ALL = 'all'
const memberItems = (members: MemberDTO[]) => [
  { value: ALL, label: t('views.filterAll') },
  ...members.map((m) => ({
    value: m.userId,
    label: m.userId === user.value?.id ? t('views.filterMine') : m.name,
  })),
]
</script>

<template>
  <div class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="calendar-toolbar">
    <div class="flex items-center gap-1 max-sm:order-2 sm:order-1">
      <UButton
        color="neutral"
        variant="outline"
        :label="t('common.today')"
        data-testid="nav-today"
        @click="$emit('today')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-chevron-left"
        :aria-label="t('views.previous')"
        data-testid="nav-prev"
        @click="$emit('previous')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-chevron-right"
        :aria-label="t('views.next')"
        data-testid="nav-next"
        @click="$emit('next')"
      />
    </div>
    <h2
      class="min-w-0 flex-1 truncate font-heading text-xl font-semibold text-highlighted max-sm:order-1 sm:order-2"
      aria-live="polite"
      data-testid="period-title"
    >
      {{ capitalizeFirst(title) }}
    </h2>
    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:order-4 max-sm:w-full sm:order-4 sm:w-full lg:order-3 lg:w-auto"
    >
      <USelect
        v-if="members.length > 1"
        :model-value="member"
        :items="memberItems(members)"
        :aria-label="t('views.member')"
        class="w-40 max-sm:flex-1"
        data-testid="member-filter"
        @update:model-value="emit('update:member', $event as string)"
      />
      <UDropdownMenu :items="colorItems" :content="{ align: 'start' }">
        <UButton
          color="neutral"
          variant="ghost"
          :icon="COLOR_MODE_ICONS[colorMode]"
          trailing-icon="i-lucide-chevron-down"
          :label="t(`colors.modes.${colorMode}`)"
          :aria-label="t('colors.colorByLabel', { mode: t(`colors.modes.${colorMode}`) })"
          data-testid="color-mode"
        />
      </UDropdownMenu>
      <USwitch
        v-if="view !== 'agenda'"
        :model-value="showShifts"
        :label="t('views.shiftsShort')"
        :ui="{ root: 'items-center', label: 'cursor-pointer max-lg:py-3' }"
        data-testid="shifts-toggle"
        @update:model-value="emit('update:showShifts', $event)"
      />
    </div>
    <div
      role="group"
      :aria-label="t('views.label')"
      class="inline-flex rounded-lg border border-default bg-elevated p-0.5 max-sm:order-3 max-sm:w-full sm:order-3 lg:order-4"
    >
      <button
        v-for="mode in VIEW_MODES"
        :key="mode"
        type="button"
        class="h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary lg:h-8"
        :class="
          view === mode
            ? 'bg-default font-semibold text-highlighted shadow-xs dark:ring dark:ring-accented'
            : 'text-muted hover:text-highlighted'
        "
        :aria-pressed="view === mode"
        :data-testid="`view-${mode}`"
        @click="$emit('update:view', mode)"
      >
        {{ t(`views.${mode}`) }}
      </button>
    </div>
  </div>
</template>
