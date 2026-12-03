<script setup lang="ts">
import type { ApiResponse, CalendarDetailDTO, PollDTO, PollStatus } from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
const route = useRoute()
const apiError = useApiError()

const id = computed(() => route.params.id as string)
const {
  data: calendarData,
  error,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const calendar = computed(() => calendarData.value?.data)
const canEdit = computed(() => calendar.value?.role !== 'viewer')

// Las fechas se muestran en la zona del navegador: se cargan solo en cliente.
const {
  data: pollsData,
  error: pollsError,
  status,
  refresh,
} = await useFetch<ApiResponse<PollDTO[]>>(() => `/api/calendars/${id.value}/polls`, {
  server: false,
})
const polls = computed(() => pollsData.value?.data ?? [])
const loading = computed(() => status.value === 'pending' && !pollsData.value)

const dateTime = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
)
const COLORS: Record<PollStatus, 'primary' | 'success' | 'neutral'> = {
  open: 'primary',
  confirmed: 'success',
  cancelled: 'neutral',
}

function confirmedLabel(poll: PollDTO) {
  const chosen = poll.options.find((option) => option.id === poll.confirmedOptionId)
  return chosen
    ? t('polls.detail.confirmedOn', { date: dateTime.value.format(new Date(chosen.startsAt)) })
    : ''
}

const formOpen = ref(false)
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <AppPageHeader
        :title="t('polls.title')"
        :description="t('polls.description', { name: calendar.name })"
        :back-to="`/calendars/${calendar.id}`"
        :back-label="t('calendar.backToCalendar')"
      >
        <template v-if="canEdit" #actions>
          <UButton
            icon="i-lucide-plus"
            :label="t('polls.new')"
            data-testid="poll-new"
            @click="formOpen = true"
          />
        </template>
      </AppPageHeader>

      <p v-if="loading" class="text-sm text-muted" role="status">{{ t('common.loading') }}</p>
      <AppErrorState v-else-if="pollsError" :message="t('polls.loadError')" @retry="refresh()" />
      <AppEmptyState
        v-else-if="polls.length === 0"
        icon="i-lucide-vote"
        :title="t('polls.empty.title')"
        :description="canEdit ? t('polls.empty.description') : t('polls.emptyViewer')"
        data-testid="polls-empty"
      />
      <ul v-else class="flex flex-col gap-3" data-testid="polls-list">
        <li v-for="poll in polls" :key="poll.id">
          <NuxtLink
            :to="`/calendars/${calendar.id}/polls/${poll.id}`"
            class="flex flex-col gap-2 rounded-lg border border-default p-4 transition hover:bg-elevated/50 focus-visible:outline-2 focus-visible:outline-primary"
            data-testid="poll-item"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <span class="min-w-0 break-words text-base font-medium text-highlighted">{{
                poll.title
              }}</span>
              <UBadge
                :color="COLORS[poll.status]"
                variant="subtle"
                :label="t(`polls.status.${poll.status}`)"
                :data-status="poll.status"
                data-testid="poll-status"
              />
            </div>
            <p class="text-sm text-muted">
              {{ t('polls.createdBy', { name: poll.createdBy.name }) }} ·
              {{ t('polls.optionCount', { count: poll.options.length }, poll.options.length) }}
            </p>
            <p v-if="confirmedLabel(poll)" class="text-sm text-highlighted">
              {{ confirmedLabel(poll) }}
            </p>
            <p v-else-if="poll.status === 'open'" class="text-sm text-muted">
              {{ Object.keys(poll.myVotes).length ? t('polls.voted') : t('polls.notVoted') }}
              <template v-if="poll.missing.length">
                · {{ t('polls.pending', { count: poll.missing.length }, poll.missing.length) }}
              </template>
            </p>
          </NuxtLink>
        </li>
      </ul>

      <PollFormModal
        v-if="canEdit"
        v-model:open="formOpen"
        :calendar-id="calendar.id"
        @created="navigateTo(`/calendars/${calendar.id}/polls/${$event.id}`)"
      />
    </template>
  </div>
</template>
