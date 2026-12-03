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
    class="overflow-hidden rounded-lg border border-default"
    role="group"
    :aria-label="t('shifts.grid')"
    data-testid="shift-grid"
  >
    <div
      class="grid grid-cols-7 border-b border-default bg-elevated text-center text-xs text-muted"
    >
      <div v-for="(name, index) in weekdays" :key="index" class="py-2">
        <span class="sm:hidden">{{ name.narrow }}</span>
        <span class="hidden sm:inline">{{ name.short }}</span>
      </div>
    </div>
    <div class="grid grid-cols-7">
      <component
        :is="paintable ? 'button' : 'div'"
        v-for="cell in cells"
        :key="cell.key"
        :type="paintable ? 'button' : undefined"
        class="min-h-16 min-w-0 border-b border-r border-default p-1 text-left sm:min-h-24"
        :class="[
          isSameMonth(cell.day, anchor) ? '' : 'bg-elevated/50',
          paintable
            ? 'cursor-pointer hover:bg-accented focus-visible:outline-2 focus-visible:outline-primary'
            : '',
        ]"
        :aria-label="paintable ? dayLabel(cell.day) : undefined"
        :data-date="cell.key"
        data-testid="shift-day"
        @click="paintable && $emit('paint', cell.key)"
      >
        <span
          class="mx-auto flex size-6 items-center justify-center rounded-full text-xs sm:mx-0 sm:size-7 sm:text-sm"
          :class="
            isSameDay(cell.day, today)
              ? 'bg-primary font-semibold text-inverted'
              : isSameMonth(cell.day, anchor)
                ? 'text-highlighted'
                : 'text-dimmed'
          "
        >
          {{ cell.day.getDate() }}
        </span>
        <span class="mt-1 flex flex-col gap-0.5">
          <span
            v-for="chip in cell.chips"
            :key="chip.key"
            class="flex min-w-0 items-center justify-center gap-0.5 rounded border px-0.5 text-[10px] font-semibold leading-4 text-highlighted sm:justify-start sm:gap-1 sm:px-1 sm:text-xs"
            :class="chip.continuation ? 'border-dashed opacity-60' : ''"
            :style="{ backgroundColor: `${chip.color}33`, borderColor: chip.color }"
            :title="chip.label"
            :aria-label="chip.label"
            :data-testid="chip.continuation ? 'shift-continuation' : 'shift-chip'"
            :data-code="chip.code"
          >
            <span
              class="hidden size-1.5 shrink-0 rounded-full sm:inline-block"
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
