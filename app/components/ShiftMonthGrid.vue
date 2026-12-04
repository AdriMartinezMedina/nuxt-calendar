<script setup lang="ts">
import { isSameDay, isSameMonth } from 'date-fns'
import type { MemberDTO, ShiftAssignmentDTO, ShiftTemplateDTO } from '~~/shared/types/api'
import { addDaysIso } from '~~/shared/utils/shifts'
import { toDateParam } from '~~/shared/utils/calendar-view'

const props = defineProps<{
  days: Date[]
  anchor: Date
  templates: ShiftTemplateDTO[]
  assignments: ShiftAssignmentDTO[]
  members: MemberDTO[]
  paintable: boolean
}>()
defineEmits<{ paint: [date: string] }>()
const { t, locale } = useI18n()
const today = new Date()

const weekdays = computed(() =>
  props.days.slice(0, 7).map((day) => ({
    short: new Intl.DateTimeFormat(locale.value, { weekday: 'short' }).format(day),
    narrow: new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' }).format(day),
  })),
)

const templateById = computed(() => new Map(props.templates.map((tpl) => [tpl.id, tpl])))
const assignmentByKey = computed(
  () => new Map(props.assignments.map((a) => [`${a.userId}|${a.date}`, a])),
)

function timeLabel(template: ShiftTemplateDTO) {
  if (!template.startTime || !template.endTime) return t('shifts.fullDay')
  return `${template.startTime}–${template.endTime}${template.crossesMidnight ? ' (+1)' : ''}`
}

interface Chip {
  key: string
  code: string
  color: string
  memberColor: string
  label: string
  continuation: boolean
}

function chipFor(member: MemberDTO, date: string): Chip[] {
  const chips: Chip[] = []
  // Un turno que cruza la medianoche también se ve, atenuado, al día siguiente.
  const previous = assignmentByKey.value.get(`${member.userId}|${addDaysIso(date, -1)}`)
  const previousTemplate = previous && templateById.value.get(previous.templateId)
  if (previousTemplate?.crossesMidnight) {
    chips.push({
      key: `${member.userId}-c`,
      code: previousTemplate.code,
      color: previousTemplate.color,
      memberColor: member.color,
      label: `${member.name}: ${t('shifts.continues')} (${previousTemplate.name}, ${timeLabel(previousTemplate)})`,
      continuation: true,
    })
  }
  const current = assignmentByKey.value.get(`${member.userId}|${date}`)
  const template = current && templateById.value.get(current.templateId)
  if (template) {
    chips.push({
      key: `${member.userId}-s`,
      code: template.code,
      color: template.color,
      memberColor: member.color,
      label: `${member.name}: ${template.name}, ${timeLabel(template)}`,
      continuation: false,
    })
  }
  return chips
}

const cells = computed(() =>
  props.days.map((day) => {
    const key = toDateParam(day)
    return {
      day,
      key,
      chips: props.members.flatMap((member) => chipFor(member, key)),
    }
  }),
)

const dayLabel = (day: Date) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(day)
</script>

<template>
  <div
    class="surface-card overflow-hidden"
    role="group"
    :aria-label="t('shifts.grid')"
    data-testid="shift-grid"
  >
    <div
      class="grid grid-cols-7 border-b border-default bg-muted text-center text-xs font-medium tracking-wide text-muted uppercase"
    >
      <div v-for="(name, index) in weekdays" :key="index" class="py-2">
        <span class="sm:hidden">{{ name.narrow }}</span>
        <span class="hidden sm:inline">{{ name.short.replace('.', '') }}</span>
      </div>
    </div>
    <div class="grid grid-cols-7">
      <component
        :is="paintable ? 'button' : 'div'"
        v-for="(cell, index) in cells"
        :key="cell.key"
        :type="paintable ? 'button' : undefined"
        class="flex min-h-18 min-w-0 flex-col border-default p-1 text-left sm:min-h-24 sm:p-1.5 lg:min-h-28"
        :class="[
          isSameMonth(cell.day, anchor) ? '' : 'bg-muted',
          (index + 1) % 7 === 0 ? '' : 'border-r',
          index >= cells.length - 7 ? '' : 'border-b',
          paintable
            ? 'cursor-pointer transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'
            : '',
        ]"
        :aria-label="paintable ? dayLabel(cell.day) : undefined"
        :data-date="cell.key"
        data-testid="shift-day"
        @click="paintable && $emit('paint', cell.key)"
      >
        <span
          class="mx-auto flex size-7 shrink-0 items-center justify-center rounded-full text-sm tabular-nums sm:mx-0"
          :class="
            isSameDay(cell.day, today)
              ? 'bg-inverted font-semibold text-inverted'
              : isSameMonth(cell.day, anchor)
                ? 'font-medium text-highlighted'
                : 'text-muted'
          "
        >
          {{ cell.day.getDate() }}
        </span>
        <span class="mt-1 flex flex-col gap-1">
          <span
            v-for="chip in cell.chips"
            :key="chip.key"
            class="flex h-5 min-w-0 items-center justify-center gap-1 rounded-md border px-0.5 text-[11px] leading-none font-semibold text-highlighted sm:h-6 sm:justify-start sm:px-1.5 sm:text-xs"
            :class="chip.continuation ? 'border-dashed opacity-60' : ''"
            :style="{ backgroundColor: `${chip.color}38`, borderColor: chip.color }"
            :title="chip.label"
            :aria-label="chip.label"
            :data-testid="chip.continuation ? 'shift-continuation' : 'shift-chip'"
            :data-code="chip.code"
          >
            <span
              class="hidden size-2 shrink-0 rounded-full sm:inline-block"
              :style="{ backgroundColor: chip.memberColor }"
              aria-hidden="true"
            />
            <span class="truncate">{{ chip.continuation ? '↳' : '' }}{{ chip.code }}</span>
          </span>
        </span>
      </component>
    </div>
  </div>
</template>
