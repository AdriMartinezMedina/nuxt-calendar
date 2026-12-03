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
    <template #body>
      <div v-if="event" class="flex flex-col gap-4" data-testid="event-detail">
        <div class="flex items-start gap-2">
          <span
            class="mt-1.5 size-3 shrink-0 rounded-full"
            :style="{ backgroundColor: event.color }"
            aria-hidden="true"
          />
          <div class="min-w-0">
            <p class="text-sm" data-testid="event-when">{{ when }}</p>
            <template v-if="!event.masked">
              <p v-if="recurrenceSummary" class="text-sm text-muted" data-testid="event-recurrence">
                {{ recurrenceSummary }}
              </p>
              <p v-if="event.location" class="text-sm text-muted">{{ event.location }}</p>
              <p class="text-xs text-muted">
                {{ t(`events.categories.${event.category}`) }} ·
                {{ t('events.createdBy', { name: event.createdBy.name }) }}
              </p>
            </template>
            <p
              v-if="event.private"
              class="mt-1 flex items-center gap-1 text-xs text-muted"
              data-testid="event-private"
            >
              <UIcon name="i-lucide-lock" class="size-3.5" aria-hidden="true" />
              {{ t('events.privateIcon') }}
            </p>
          </div>
        </div>
        <template v-if="!event.masked">
          <p v-if="event.description" class="whitespace-pre-line text-sm">
            {{ event.description }}
          </p>

          <section>
            <h3 class="mb-2 text-sm font-medium text-highlighted">
              {{ t('events.attendance.label') }}
            </h3>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="status in ATTENDANCE_STATUSES"
                :key="status"
                size="sm"
                :variant="event.myStatus === status ? 'solid' : 'outline'"
                :aria-pressed="event.myStatus === status"
                :loading="saving"
                :label="t(`events.attendance.${status}`)"
                :data-testid="`rsvp-${status}`"
                @click="respond(status)"
              />
            </div>
            <p v-if="event.attendees.length === 0" class="mt-2 text-sm text-muted">
              {{ t('events.attendance.none') }}
            </p>
            <ul v-else class="mt-2 flex flex-col gap-1 text-sm" data-testid="attendees">
              <li v-for="attendee in event.attendees" :key="attendee.userId">
                {{ attendee.name }} — {{ t(`events.attendance.${attendee.status}`) }}
              </li>
            </ul>
          </section>

          <div v-if="canEdit" class="flex justify-end gap-2">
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
              data-testid="event-edit"
              @click="emit('edit', event)"
            />
          </div>
        </template>
      </div>
    </template>
  </UModal>
</template>
