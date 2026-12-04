<script setup lang="ts">
import { ATTENDANCE_STATUSES } from '~~/shared/constants'
import { eventSpan } from '~~/shared/utils/calendar-view'
import type { ApiResponse, AttendanceStatus, EventDTO } from '~~/shared/types/api'

const props = defineProps<{ calendarId: string; event: EventDTO | null; canEdit: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: []; edit: [event: EventDTO]; delete: [event: EventDTO] }>()
const { t, locale } = useI18n()
const toast = useToast()
const apiError = useApiError()
const saving = ref(false)

const when = computed(() => {
  if (!props.event) return ''
  const { start, end } = eventSpan(props.event)
  if (props.event.allDay) {
    const fmt = new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' })
    // El fin de eventos de todo el día es exclusivo; se muestra el último día incluido.
    const last = new Date(end.getTime() - 1)
    return fmt.format(start) === fmt.format(last)
      ? fmt.format(start)
      : `${fmt.format(start)} – ${fmt.format(last)}`
  }
  const fmt = new Intl.DateTimeFormat(locale.value, { dateStyle: 'full', timeStyle: 'short' })
  return `${fmt.format(start)} – ${fmt.format(end)}`
})

const recurrenceSummary = computed(() => {
  const rule = props.event?.recurrence
  if (!rule) return ''
  const parts = [
    t('events.recurrence.summary', {
      n: rule.interval,
      unit: t(`events.recurrence.unit.${rule.freq}`, rule.interval),
    }),
  ]
  if (rule.until) {
    const [y, m, d] = rule.until.split('-').map(Number) as [number, number, number]
    parts.push(
      t('events.recurrence.summaryUntil', {
        date: new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }).format(
          new Date(y, m - 1, d),
        ),
      }),
    )
  } else if (rule.count) {
    parts.push(t('events.recurrence.summaryCount', { count: rule.count }))
  }
  return parts.join(', ')
})

async function respond(status: AttendanceStatus) {
  if (!props.event) return
  saving.value = true
  try {
    await $fetch<ApiResponse<unknown>>(
      `/api/calendars/${props.calendarId}/events/${encodeURIComponent(props.event.id)}/attendance`,
      { method: 'PUT', body: { status } },
    )
    emit('changed')
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" :title="event ? eventTitle(event, t) : ''">
    <template #title>
      <span v-if="event" class="flex min-w-0 items-center gap-2.5">
        <span
          class="size-3 shrink-0 rounded-full"
          :style="{ backgroundColor: event.color }"
          aria-hidden="true"
        />
        <span class="min-w-0 break-words" :class="{ italic: event.masked }">{{
          eventTitle(event, t)
        }}</span>
      </span>
    </template>
    <template #body>
      <div v-if="event" class="flex flex-col gap-5" data-testid="event-detail">
        <ul class="flex flex-col gap-3 text-sm">
          <li class="flex items-start gap-3">
            <UIcon
              name="i-lucide-clock"
              class="mt-0.5 size-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span class="text-highlighted" data-testid="event-when">{{ when }}</span>
          </li>
          <template v-if="!event.masked">
            <li v-if="recurrenceSummary" class="flex items-start gap-3">
              <UIcon
                name="i-lucide-repeat"
                class="mt-0.5 size-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span data-testid="event-recurrence">{{ recurrenceSummary }}</span>
            </li>
            <li v-if="event.location" class="flex items-start gap-3">
              <UIcon
                name="i-lucide-map-pin"
                class="mt-0.5 size-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span class="min-w-0 break-words">{{ event.location }}</span>
            </li>
            <li class="flex items-start gap-3">
              <UIcon
                name="i-lucide-tag"
                class="mt-0.5 size-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span>{{ t(`events.categories.${event.category}`) }}</span>
            </li>
            <li class="flex items-start gap-3">
              <UIcon
                name="i-lucide-user"
                class="mt-0.5 size-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span>{{ t('events.createdBy', { name: event.createdBy.name }) }}</span>
            </li>
          </template>
          <li v-if="event.private" class="flex items-start gap-3" data-testid="event-private">
            <UIcon
              name="i-lucide-lock"
              class="mt-0.5 size-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span class="text-muted">{{ t('events.privateIcon') }}</span>
          </li>
        </ul>
        <template v-if="!event.masked">
          <p
            v-if="event.description"
            class="rounded-lg bg-muted p-3 text-sm whitespace-pre-line text-default"
          >
            {{ event.description }}
          </p>

          <section class="flex flex-col gap-3 border-t border-default pt-4">
            <h3 class="font-heading text-base font-semibold text-highlighted">
              {{ t('events.attendance.label') }}
            </h3>
            <div
              class="grid grid-cols-3 gap-1 rounded-lg bg-elevated p-1"
              role="group"
              :aria-label="t('events.attendance.label')"
            >
              <button
                v-for="status in ATTENDANCE_STATUSES"
                :key="status"
                type="button"
                class="flex min-h-11 items-center justify-center rounded-md px-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 lg:min-h-9"
                :class="
                  event.myStatus === status
                    ? 'bg-default text-highlighted shadow-xs'
                    : 'text-muted hover:text-highlighted'
                "
                :aria-pressed="event.myStatus === status"
                :disabled="saving"
                :data-testid="`rsvp-${status}`"
                @click="respond(status)"
              >
                {{ t(`events.attendance.${status}`) }}
              </button>
            </div>
            <p v-if="event.attendees.length === 0" class="text-sm text-muted">
              {{ t('events.attendance.none') }}
            </p>
            <ul v-else class="flex flex-col gap-2 text-sm" data-testid="attendees">
              <li
                v-for="attendee in event.attendees"
                :key="attendee.userId"
                class="flex items-center gap-2.5"
              >
                <MemberAvatar :name="attendee.name" size="sm" />
                <span class="text-muted"
                  ><span class="font-medium text-highlighted">{{ attendee.name }}</span> —
                  {{ t(`events.attendance.${attendee.status}`) }}</span
                >
              </li>
            </ul>
          </section>
        </template>
      </div>
    </template>
    <template v-if="event && !event.masked && canEdit" #footer>
      <div class="flex w-full items-center justify-between gap-2">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          :label="t('common.delete')"
          data-testid="event-delete"
          @click="emit('delete', event)"
        />
        <UButton
          icon="i-lucide-pencil"
          :label="t('common.edit')"
          class="max-sm:flex-1 max-sm:justify-center sm:min-w-28 sm:justify-center"
          data-testid="event-edit"
          @click="emit('edit', event)"
        />
      </div>
    </template>
  </UModal>
</template>
