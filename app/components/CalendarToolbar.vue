<script setup lang="ts">
import { VIEW_MODES, type ViewMode } from '~~/shared/utils/calendar-view'
import type { MemberDTO } from '~~/shared/types/api'

defineProps<{
  title: string
  view: ViewMode
  members: MemberDTO[]
  member: string
  showShifts: boolean
}>()
defineEmits<{
  previous: []
  next: []
  today: []
  'update:view': [view: ViewMode]
  'update:member': [member: string]
  'update:showShifts': [value: boolean]
}>()
const { t } = useI18n()
const { user } = useUserSession()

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
  <div class="mb-4 flex flex-col gap-3" data-testid="calendar-toolbar">
    <div class="flex flex-wrap items-center gap-2">
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        :label="t('common.today')"
        data-testid="nav-today"
        @click="$emit('today')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-chevron-left"
        :aria-label="t('views.previous')"
        data-testid="nav-prev"
        @click="$emit('previous')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-chevron-right"
        :aria-label="t('views.next')"
        data-testid="nav-next"
        @click="$emit('next')"
      />
      <h2
        class="min-w-0 flex-1 truncate text-lg font-semibold capitalize"
        data-testid="period-title"
      >
        {{ title }}
      </h2>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <div
        role="group"
        :aria-label="t('views.label')"
        class="inline-flex rounded-lg border border-default p-0.5"
      >
        <UButton
          v-for="mode in VIEW_MODES"
          :key="mode"
          size="xs"
          color="neutral"
          :variant="view === mode ? 'solid' : 'ghost'"
          :aria-pressed="view === mode"
          :label="t(`views.${mode}`)"
          :data-testid="`view-${mode}`"
          @click="$emit('update:view', mode)"
        />
      </div>
      <USelect
        v-if="members.length > 1"
        :model-value="member"
        :items="memberItems(members)"
        :aria-label="t('views.member')"
        class="w-44"
        data-testid="member-filter"
        @update:model-value="$emit('update:member', $event as string)"
      />
      <USwitch
        v-if="view !== 'agenda'"
        :model-value="showShifts"
        :label="t('views.shifts')"
        data-testid="shifts-toggle"
        @update:model-value="$emit('update:showShifts', $event)"
      />
    </div>
  </div>
</template>
