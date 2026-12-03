<script setup lang="ts">
import { addDays, endOfMonth, startOfMonth } from 'date-fns'
import type {
  ApiResponse,
  CalendarDetailDTO,
  MemberDTO,
  ShiftAssignmentDTO,
  ShiftTemplateDTO,
} from '~~/shared/types/api'
import {
  daysOf,
  formatPeriodTitle,
  parseDateParam,
  shiftAnchor,
  toDateParam,
  visibleRange,
} from '~~/shared/utils/calendar-view'

definePageMeta({ middleware: 'auth' })

const ERASE = 'erase'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const apiError = useApiError()
const { user } = useUserSession()

const id = computed(() => route.params.id as string)
const {
  data: calendarData,
  error,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const { data: membersData } = await useFetch<ApiResponse<MemberDTO[]>>(
  () => `/api/calendars/${id.value}/members`,
)
const { data: templatesData, refresh: refreshTemplates } = await useFetch<
  ApiResponse<ShiftTemplateDTO[]>
>(() => `/api/calendars/${id.value}/shift-templates`)

const calendar = computed(() => calendarData.value?.data)
const members = computed(() => membersData.value?.data ?? [])
const templates = computed(() => templatesData.value?.data ?? [])
const canEdit = computed(() => calendar.value?.role !== 'viewer')

const anchor = computed(() => parseDateParam(route.query.date))
const range = computed(() => visibleRange('month', anchor.value))
const days = computed(() => daysOf(range.value))
const title = computed(() => formatPeriodTitle('month', anchor.value, locale.value))
// Un día antes, para poder pintar la continuación de un turno nocturno del día previo.
const fetchFrom = computed(() => toDateParam(addDays(days.value[0]!, -1)))
const fetchTo = computed(() => toDateParam(days.value[days.value.length - 1]!))

const {
  data: assignmentsData,
  error: assignmentsError,
  refresh: refreshAssignments,
} = await useFetch<ApiResponse<ShiftAssignmentDTO[]>>(() => `/api/calendars/${id.value}/shifts`, {
  server: false,
  query: computed(() => ({ from: fetchFrom.value, to: fetchTo.value })),
})
const assignments = computed(() => assignmentsData.value?.data ?? [])

function go(date: Date) {
  router.push({ query: { date: toDateParam(date) } })
}

const brush = ref<string | null>(null)
const target = ref('')
watchEffect(() => {
  if (!target.value && members.value.length) {
    target.value =
      members.value.find((m) => m.userId === user.value?.id)?.userId ?? members.value[0]!.userId
  }
})

const memberItems = computed(() => members.value.map((m) => ({ value: m.userId, label: m.name })))
const templatesOpen = ref(false)
const patternOpen = ref(false)
const monthBounds = computed(() => ({
  from: toDateParam(startOfMonth(anchor.value)),
  to: toDateParam(endOfMonth(anchor.value)),
}))

async function paint(date: string) {
  if (!brush.value || !target.value) return
  const templateId = brush.value === ERASE ? null : brush.value
  const userId = target.value
  const previous = assignmentsData.value
  const others = assignments.value.filter((a) => !(a.userId === userId && a.date === date))
  assignmentsData.value = {
    data: templateId ? [...others, { userId, date, templateId }] : others,
  }
  try {
    await $fetch(`/api/calendars/${id.value}/shifts`, {
      method: 'PUT',
      body: { userId, assignments: [{ date, templateId }] },
    })
  } catch (e) {
    assignmentsData.value = previous
    toast.add({ title: apiError(e), color: 'error' })
  }
}

const hours = (template: ShiftTemplateDTO) =>
  template.startTime && template.endTime
    ? `${template.startTime}–${template.endTime}${template.crossesMidnight ? ' (+1)' : ''}`
    : t('shifts.fullDay')
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <AppPageHeader
        :title="t('shifts.title')"
        :description="calendar.name"
        :back-to="`/calendars/${calendar.id}`"
        :back-label="t('calendar.backToCalendar')"
      >
        <template #actions>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-layout-list"
            :label="t('shifts.templates')"
            data-testid="shift-templates-open"
            @click="templatesOpen = true"
          />
          <UButton
            v-if="canEdit"
            icon="i-lucide-repeat"
            :label="t('shifts.pattern')"
            :disabled="templates.length === 0"
            data-testid="shift-pattern-open"
            @click="patternOpen = true"
          />
        </template>
      </AppPageHeader>

      <div class="mb-4 flex flex-wrap items-center gap-2" data-testid="shift-toolbar">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          :label="t('common.today')"
          data-testid="nav-today"
          @click="go(new Date())"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-left"
          :aria-label="t('views.previous')"
          data-testid="nav-prev"
          @click="go(shiftAnchor('month', anchor, -1))"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-right"
          :aria-label="t('views.next')"
          data-testid="nav-next"
          @click="go(shiftAnchor('month', anchor, 1))"
        />
        <h2
          class="min-w-0 flex-1 truncate text-lg font-semibold capitalize"
          data-testid="period-title"
        >
          {{ title }}
        </h2>
      </div>

      <section
        v-if="canEdit && templates.length"
        class="mb-4 flex flex-col gap-3"
        :aria-label="t('shifts.brush')"
      >
        <div class="flex flex-wrap items-center gap-2">
          <USelect
            v-model="target"
            :items="memberItems"
            :aria-label="t('shifts.member')"
            class="w-44"
            data-testid="shift-member"
          />
          <div
            class="flex flex-wrap items-center gap-1.5"
            role="group"
            :aria-label="t('shifts.brush')"
          >
            <button
              v-for="template in templates"
              :key="template.id"
              type="button"
              class="flex h-9 min-w-9 items-center justify-center rounded border px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary"
              :class="brush === template.id ? 'ring-2 ring-highlighted' : ''"
              :style="{ backgroundColor: `${template.color}33`, borderColor: template.color }"
              :title="`${template.name} · ${hours(template)}`"
              :aria-label="`${template.name} (${hours(template)})`"
              :aria-pressed="brush === template.id"
              :data-testid="`brush-${template.code}`"
              @click="brush = brush === template.id ? null : template.id"
            >
              {{ template.code }}
            </button>
            <UButton
              color="neutral"
              :variant="brush === ERASE ? 'solid' : 'outline'"
              icon="i-lucide-eraser"
              :aria-label="t('shifts.erase')"
              :aria-pressed="brush === ERASE"
              data-testid="brush-erase"
              @click="brush = brush === ERASE ? null : ERASE"
            />
          </div>
        </div>
        <p class="text-sm text-muted">{{ t('shifts.hint') }}</p>
      </section>
      <p v-else-if="!canEdit" class="mb-4 text-sm text-muted">{{ t('shifts.viewerHint') }}</p>
      <div
        v-else
        class="mb-4 flex flex-col items-start gap-2 rounded-lg border border-dashed border-default p-4"
        data-testid="shift-empty"
      >
        <p class="text-sm text-muted">{{ t('shifts.empty') }}</p>
        <UButton :label="t('shifts.templates')" @click="templatesOpen = true" />
      </div>

      <AppErrorState
        v-if="assignmentsError"
        class="mb-4"
        :message="t('shifts.loadError')"
        @retry="refreshAssignments()"
      />
      <ClientOnly>
        <ShiftMonthGrid
          :days="days"
          :anchor="anchor"
          :templates="templates"
          :assignments="assignments"
          :members="members"
          :paintable="canEdit && !!brush"
          @paint="paint"
        />
      </ClientOnly>

      <ul
        v-if="templates.length"
        class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
        data-testid="shift-legend"
      >
        <li v-for="template in templates" :key="template.id" class="flex items-center gap-1.5">
          <span
            class="inline-flex size-5 items-center justify-center rounded border font-semibold text-highlighted"
            :style="{ backgroundColor: `${template.color}33`, borderColor: template.color }"
            >{{ template.code }}</span
          >
          {{ template.name }} · {{ hours(template) }}
        </li>
      </ul>

      <ShiftTemplatesModal
        v-model:open="templatesOpen"
        :calendar-id="calendar.id"
        :templates="templates"
        :can-edit="canEdit"
        @changed="
          () => {
            refreshTemplates()
            refreshAssignments()
          }
        "
      />
      <ShiftPatternModal
        v-model:open="patternOpen"
        :calendar-id="calendar.id"
        :templates="templates"
        :members="members"
        :default-member="target"
        :from="monthBounds.from"
        :to="monthBounds.to"
        @applied="refreshAssignments()"
      />
    </template>
  </div>
</template>
