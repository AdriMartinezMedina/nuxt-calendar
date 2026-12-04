<script setup lang="ts">
import type {
  ApiResponse,
  CalendarDetailDTO,
  MemberDTO,
  PollDTO,
  PollStatus,
} from '~~/shared/types/api'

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
const { data: membersData } = await useFetch<ApiResponse<MemberDTO[]>>(
  () => `/api/calendars/${id.value}/members`,
)
const memberCount = computed(() => membersData.value?.data.length ?? 0)
const votedCount = (poll: PollDTO) => Math.max(memberCount.value - poll.missing.length, 0)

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
      <CalendarHeader
        :calendar="calendar"
        section
        :title="t('polls.title')"
        :description="t('polls.description', { name: calendar.name })"
      >
        <template v-if="canEdit" #actions>
          <UButton
            icon="i-lucide-plus"
            :label="t('polls.new')"
            data-testid="poll-new"
            @click="formOpen = true"
          />
        </template>
      </CalendarHeader>

      <p v-if="loading" class="text-sm text-muted" role="status">{{ t('common.loading') }}</p>
      <AppErrorState v-else-if="pollsError" :message="t('polls.loadError')" @retry="refresh()" />
      <AppEmptyState
        v-else-if="polls.length === 0"
        icon="i-lucide-vote"
        :title="t('polls.empty.title')"
        :description="canEdit ? t('polls.empty.description') : t('polls.emptyViewer')"
        data-testid="polls-empty"
      />
      <ul v-else class="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" data-testid="polls-list">
        <li v-for="poll in polls" :key="poll.id">
          <NuxtLink
            :to="`/calendars/${calendar.id}/polls/${poll.id}`"
            class="surface-card flex h-full flex-col gap-3 p-4 transition hover:border-accented focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5"
            :class="{ 'opacity-75': poll.status === 'cancelled' }"
            data-testid="poll-item"
          >
            <div class="flex items-start justify-between gap-3">
              <span
                class="min-w-0 font-heading text-lg leading-snug font-semibold break-words text-highlighted"
                >{{ poll.title }}</span
              >
              <UBadge
                :color="COLORS[poll.status]"
                :variant="poll.status === 'open' ? 'outline' : 'subtle'"
                :label="t(`polls.status.${poll.status}`)"
                class="shrink-0 rounded-full"
                :data-status="poll.status"
                data-testid="poll-status"
              />
            </div>
            <p class="text-sm text-muted">
              {{ t('polls.createdBy', { name: poll.createdBy.name }) }} ·
              {{ t('polls.optionCount', { count: poll.options.length }, poll.options.length) }}
            </p>
            <p v-if="poll.location" class="flex items-center gap-1.5 text-sm text-default">
              <UIcon
                name="i-lucide-map-pin"
                class="size-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span class="truncate">{{ poll.location }}</span>
            </p>
            <div class="mt-auto flex flex-col gap-2 border-t border-default pt-3">
              <p
                v-if="confirmedLabel(poll)"
                class="flex items-center gap-1.5 text-sm font-medium text-highlighted"
              >
                <UIcon
                  name="i-lucide-circle-check"
                  class="size-4 shrink-0 text-success"
                  aria-hidden="true"
                />
                {{ confirmedLabel(poll) }}
              </p>
              <template v-else-if="poll.status === 'open'">
                <div v-if="memberCount" class="flex items-center gap-2">
                  <UProgress
                    :model-value="votedCount(poll)"
                    :max="memberCount"
                    size="sm"
                    class="flex-1"
                    :aria-label="t('polls.participationLabel')"
                  />
                  <span class="shrink-0 text-xs font-medium text-muted tabular-nums">{{
                    t('polls.participation', { voted: votedCount(poll), total: memberCount })
                  }}</span>
                </div>
                <p class="text-sm text-muted">
                  {{ Object.keys(poll.myVotes).length ? t('polls.voted') : t('polls.notVoted') }}
                  <template v-if="poll.missing.length">
                    · {{ t('polls.pending', { count: poll.missing.length }, poll.missing.length) }}
                  </template>
                </p>
              </template>
            </div>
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
