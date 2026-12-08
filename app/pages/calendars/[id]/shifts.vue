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
const { preferences } = usePreferences()
const range = computed(() => visibleRange('month', anchor.value, preferences.value.weekStart))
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
      <CalendarHeader
        :calendar="calendar"
        section
        :title="t('shifts.title')"
        :description="t('shifts.description')"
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
      </CalendarHeader>

      <div class="mb-4 flex flex-wrap items-center gap-2" data-testid="shift-toolbar">
        <h2
          class="order-first min-w-0 flex-1 truncate font-heading text-xl font-semibold text-highlighted sm:order-none sm:flex-none"
          aria-live="polite"
          data-testid="period-title"
        >
          {{ capitalizeFirst(title) }}
        </h2>
        <div class="flex items-center gap-1 sm:order-first">
          <UButton
            color="neutral"
            variant="outline"
            :label="t('common.today')"
            data-testid="nav-today"
            @click="go(new Date())"
          />
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-chevron-left"
            :aria-label="t('views.previous')"
            data-testid="nav-prev"
            @click="go(shiftAnchor('month', anchor, -1))"
          />
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-chevron-right"
            :aria-label="t('views.next')"
            data-testid="nav-next"
            @click="go(shiftAnchor('month', anchor, 1))"
          />
        </div>
      </div>

      <section
        v-if="templates.length"
        class="surface-card mb-4 flex flex-col gap-3 p-3 sm:p-4"
        :class="canEdit ? 'sm:sticky sm:top-18 sm:z-10' : ''"
        :aria-label="canEdit ? t('shifts.brush') : t('shifts.template.list')"
        data-testid="shift-legend"
      >
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <USelect
            v-if="canEdit"
            v-model="target"
            :items="memberItems"
            :aria-label="t('shifts.member')"
            class="w-full shrink-0 sm:w-52"
            data-testid="shift-member"
          />
          <div
            class="-mx-3 flex items-center gap-2 overflow-x-auto px-3 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0"
            :role="canEdit ? 'group' : 'list'"
            :aria-label="canEdit ? t('shifts.brush') : undefined"
          >
            <component
              :is="canEdit ? 'button' : 'div'"
              v-for="template in templates"
              :key="template.id"
              :type="canEdit ? 'button' : undefined"
              :role="canEdit ? undefined : 'listitem'"
              class="flex h-12 shrink-0 items-center gap-2.5 rounded-lg border bg-default py-1.5 pr-3 pl-1.5 text-left transition"
              :class="[
                canEdit
                  ? 'hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                  : '',
                brush === template.id ? 'border-inverted ring-2 ring-inverted' : 'border-default',
              ]"
              :title="canEdit ? `${template.name} · ${hours(template)}` : undefined"
              :aria-label="canEdit ? `${template.name} (${hours(template)})` : undefined"
              :aria-pressed="canEdit ? brush === template.id : undefined"
              :data-testid="canEdit ? `brush-${template.code}` : undefined"
              @click="canEdit && (brush = brush === template.id ? null : template.id)"
            >
              <span
                class="flex size-9 items-center justify-center rounded-md border font-heading text-base font-bold text-highlighted"
                :style="{ backgroundColor: `${template.color}38`, borderColor: template.color }"
                aria-hidden="true"
                >{{ template.code }}</span
              >
              <span class="flex flex-col leading-tight">
                <span class="text-sm font-semibold text-highlighted">{{ template.name }}</span>
                <span class="text-xs text-muted tabular-nums">{{ hours(template) }}</span>
              </span>
            </component>
            <button
              v-if="canEdit"
              type="button"
              class="flex h-12 shrink-0 items-center gap-2 rounded-lg border bg-default px-3 text-sm font-semibold text-highlighted transition hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="brush === ERASE ? 'border-inverted ring-2 ring-inverted' : 'border-default'"
              :aria-pressed="brush === ERASE"
              data-testid="brush-erase"
              @click="brush = brush === ERASE ? null : ERASE"
            >
              <UIcon name="i-lucide-eraser" class="size-5" aria-hidden="true" />
              {{ t('shifts.erase') }}
            </button>
          </div>
        </div>
        <p class="flex items-center gap-1.5 text-sm text-muted">
          <UIcon name="i-lucide-info" class="size-4 shrink-0" aria-hidden="true" />
          {{ canEdit ? t('shifts.hint') : t('shifts.viewerHint') }}
        </p>
      </section>
      <p v-else-if="!canEdit" class="mb-4 text-sm text-muted">{{ t('shifts.emptyViewer') }}</p>
      <AppEmptyState
        v-else
        class="mb-4"
        icon="i-lucide-briefcase"
        :title="t('shifts.template.list')"
        :description="t('shifts.empty')"
        data-testid="shift-empty"
      >
        <UButton :label="t('shifts.templates')" @click="templatesOpen = true" />
      </AppEmptyState>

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
