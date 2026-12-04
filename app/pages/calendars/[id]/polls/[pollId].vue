<script setup lang="ts">
import { format } from 'date-fns'
import type {
  ApiResponse,
  CalendarDetailDTO,
  PollDTO,
  PollOptionDTO,
  PollVote,
} from '~~/shared/types/api'
import { POLL_VOTES } from '~~/shared/constants'

definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
const route = useRoute()
const toast = useToast()
const apiError = useApiError()
const { user } = useUserSession()

const id = computed(() => route.params.id as string)
const pollId = computed(() => route.params.pollId as string)
const pollUrl = computed(() => `/api/calendars/${id.value}/polls/${pollId.value}`)

const {
  data: calendarData,
  error,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const calendar = computed(() => calendarData.value?.data)

// Las fechas se muestran en la zona del navegador: se cargan solo en cliente.
const {
  data: pollData,
  error: pollError,
  status,
  refresh,
} = await useFetch<ApiResponse<PollDTO>>(pollUrl, { server: false })
const poll = computed(() => pollData.value?.data)
const loading = computed(() => status.value === 'pending' && !pollData.value)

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
const timeOnly = computed(
  () => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }),
)
const startLabel = (option: PollOptionDTO) => dateTime.value.format(new Date(option.startsAt))
const rangeLabel = (option: PollOptionDTO) =>
  t('polls.range', { from: startLabel(option), to: timeOnly.value.format(new Date(option.endsAt)) })

const datePart = (option: PollOptionDTO, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale.value, options).format(new Date(option.startsAt)).replace('.', '')
const totalVotes = (option: PollOptionDTO) =>
  option.counts.yes + option.counts.maybe + option.counts.no
const share = (option: PollOptionDTO, value: PollVote) =>
  totalVotes(option) ? `${(option.counts[value] / totalVotes(option)) * 100}%` : '0%'
const VOTE_TEXT: Record<PollVote, string> = {
  yes: 'text-success',
  maybe: 'text-warning',
  no: 'text-error',
}
const VOTE_BAR: Record<PollVote, string> = {
  yes: 'bg-success',
  maybe: 'bg-warning',
  no: 'bg-error',
}

const VOTE_ICONS: Record<PollVote, string> = {
  yes: 'i-lucide-check',
  maybe: 'i-lucide-circle-help',
  no: 'i-lucide-x',
}
const VOTE_COLORS: Record<PollVote, 'success' | 'warning' | 'error'> = {
  yes: 'success',
  maybe: 'warning',
  no: 'error',
}

const isOpen = computed(() => poll.value?.status === 'open')
const canManage = computed(
  () =>
    !!poll.value &&
    calendar.value?.role !== 'viewer' &&
    (calendar.value?.role === 'owner' || poll.value.createdBy.id === user.value?.id),
)

const memberRows = computed(() => {
  if (!poll.value) return []
  const rows = new Map<string, string>(poll.value.missing.map((m) => [m.userId, m.name]))
  for (const option of poll.value.options)
    for (const vote of option.votes) rows.set(vote.userId, vote.name)
  return [...rows]
    .map(([userId, name]) => ({ userId, name }))
    .sort((a, b) => a.name.localeCompare(b.name))
})
const voteOf = (option: PollOptionDTO, userId: string) =>
  option.votes.find((v) => v.userId === userId)?.vote

const voting = ref(false)
async function vote(option: PollOptionDTO, value: PollVote) {
  if (voting.value) return
  voting.value = true
  try {
    const response = await $fetch<ApiResponse<PollDTO>>(`${pollUrl.value}/votes`, {
      method: 'PUT',
      body: { votes: [{ optionId: option.id, vote: value }] },
    })
    pollData.value = response
    toast.add({ title: t('polls.vote.saved'), color: 'success' })
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
    await refresh()
  } finally {
    voting.value = false
  }
}

type Action = 'confirm' | 'cancel' | 'delete'
const pending = ref<{ action: Action; option?: PollOptionDTO } | null>(null)
const working = ref(false)
const dialogOpen = computed({
  get: () => pending.value !== null,
  set: (value) => {
    if (!value) pending.value = null
  },
})
const dialog = computed(() => {
  const current = pending.value
  if (!current) return { title: '', description: '', label: '' }
  if (current.action === 'confirm') {
    return {
      title: t('polls.confirm.title'),
      description: t('polls.confirm.description', {
        date: current.option ? startLabel(current.option) : '',
      }),
      label: t('polls.confirm.action'),
    }
  }
  return {
    title: t(`polls.${current.action}.title`),
    description: t(`polls.${current.action}.description`),
    label: t(`polls.${current.action}.action`),
  }
})

async function runAction() {
  const current = pending.value
  if (!current) return
  working.value = true
  try {
    if (current.action === 'delete') {
      await $fetch(pollUrl.value, { method: 'DELETE' })
      toast.add({ title: t('polls.delete.done'), color: 'success' })
      pending.value = null
      await navigateTo(`/calendars/${id.value}/polls`)
      return
    }
    const response =
      current.action === 'confirm'
        ? await $fetch<ApiResponse<PollDTO>>(`${pollUrl.value}/confirm`, {
            method: 'POST',
            body: { optionId: current.option!.id },
          })
        : await $fetch<ApiResponse<PollDTO>>(pollUrl.value, {
            method: 'PATCH',
            body: { status: 'cancelled' },
          })
    pollData.value = response
    toast.add({ title: t(`polls.${current.action}.done`), color: 'success' })
    pending.value = null
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
    pending.value = null
    await refresh()
  } finally {
    working.value = false
  }
}

const confirmedOption = computed(() =>
  poll.value?.options.find((o) => o.id === poll.value?.confirmedOptionId),
)
const eventLink = computed(() =>
  confirmedOption.value
    ? `/calendars/${id.value}?view=month&date=${format(new Date(confirmedOption.value.startsAt), 'yyyy-MM-dd')}`
    : null,
)
const closesLabel = computed(() =>
  poll.value?.closesAt ? dateTime.value.format(new Date(poll.value.closesAt)) : '',
)
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <CalendarHeader
        :calendar="calendar"
        section
        :title="poll?.title ?? t('polls.title')"
        :description="poll?.description ?? undefined"
        :back-to="`/calendars/${calendar.id}/polls`"
        :back-label="t('polls.back')"
      >
        <template v-if="poll && canManage" #actions>
          <UButton
            v-if="isOpen"
            color="neutral"
            variant="outline"
            icon="i-lucide-ban"
            :label="t('polls.cancel.action')"
            data-testid="poll-cancel"
            @click="pending = { action: 'cancel' }"
          />
          <UButton
            color="error"
            variant="outline"
            icon="i-lucide-trash-2"
            :label="t('polls.delete.action')"
            data-testid="poll-delete"
            @click="pending = { action: 'delete' }"
          />
        </template>
      </CalendarHeader>

      <p v-if="loading" class="text-sm text-muted" role="status">{{ t('common.loading') }}</p>
      <AppErrorState v-else-if="pollError" :message="apiError(pollError)" @retry="refresh()" />
      <div v-else-if="poll" class="flex flex-col gap-6">
        <section
          class="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:p-5"
          :aria-label="t('polls.title')"
        >
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              :color="
                poll.status === 'open'
                  ? 'primary'
                  : poll.status === 'confirmed'
                    ? 'success'
                    : 'neutral'
              "
              :variant="poll.status === 'open' ? 'outline' : 'subtle'"
              class="rounded-full"
              :label="t(`polls.status.${poll.status}`)"
              :data-status="poll.status"
              data-testid="poll-status"
            />
            <span class="text-sm text-muted">{{
              t('polls.createdBy', { name: poll.createdBy.name })
            }}</span>
          </div>
          <p v-if="poll.location" class="flex items-center gap-1.5 text-sm text-default">
            <UIcon name="i-lucide-map-pin" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            <span class="min-w-0 break-words">{{ poll.location }}</span>
          </p>
          <p v-if="closesLabel && isOpen" class="flex items-center gap-1.5 text-sm text-default">
            <UIcon name="i-lucide-clock" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            {{ t('polls.detail.closesAt', { date: closesLabel }) }}
          </p>
          <p
            v-if="isOpen"
            class="flex items-center gap-1.5 text-sm text-default"
            data-testid="poll-missing"
          >
            <UIcon name="i-lucide-users" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            {{
              poll.missing.length
                ? t('polls.detail.missing', { names: poll.missing.map((m) => m.name).join(', ') })
                : t('polls.detail.allVoted')
            }}
          </p>
          <div
            v-if="poll.status === 'confirmed' && confirmedOption"
            class="flex flex-wrap items-center gap-3 sm:basis-full"
          >
            <p
              class="flex items-center gap-1.5 text-sm font-semibold text-highlighted"
              data-testid="poll-confirmed"
            >
              <UIcon name="i-lucide-circle-check" class="size-4 text-success" aria-hidden="true" />
              {{ t('polls.detail.confirmedOn', { date: startLabel(confirmedOption) }) }}
            </p>
            <UButton
              v-if="eventLink"
              :to="eventLink"
              color="neutral"
              variant="outline"
              size="md"
              icon="i-lucide-calendar-check"
              :label="t('polls.detail.viewEvent')"
              data-testid="poll-view-event"
            />
          </div>
        </section>

        <section aria-labelledby="poll-options-title">
          <h2
            id="poll-options-title"
            class="mb-3 font-heading text-lg font-semibold text-highlighted"
          >
            {{ t('polls.detail.options') }}
          </h2>
          <ul class="grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4" data-testid="poll-options">
            <li
              v-for="option in poll.options"
              :key="option.id"
              class="surface-card flex flex-col gap-4 p-4 sm:p-5"
              :class="{
                'border-inverted ring-1 ring-inverted': option.id === poll.bestOptionId && isOpen,
                'border-success ring-1 ring-success': option.id === poll.confirmedOptionId,
              }"
              data-testid="poll-option"
              :data-best="option.id === poll.bestOptionId"
              :data-chosen="option.id === poll.confirmedOptionId"
            >
              <div class="flex items-start gap-3">
                <div
                  class="flex w-14 shrink-0 flex-col items-center rounded-lg border border-default bg-muted py-1.5 text-center"
                  aria-hidden="true"
                >
                  <span class="text-[11px] font-semibold tracking-wide text-muted uppercase">{{
                    datePart(option, { weekday: 'short' })
                  }}</span>
                  <span
                    class="font-heading text-2xl leading-none font-bold text-highlighted tabular-nums"
                    >{{ datePart(option, { day: 'numeric' }) }}</span
                  >
                  <span class="text-[11px] font-medium text-muted uppercase">{{
                    datePart(option, { month: 'short' })
                  }}</span>
                </div>
                <div class="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                  <span class="text-sm font-semibold break-words text-highlighted tabular-nums">{{
                    rangeLabel(option)
                  }}</span>
                  <UBadge
                    v-if="option.id === poll.bestOptionId && isOpen"
                    color="primary"
                    icon="i-lucide-star"
                    class="rounded-full"
                    :label="t('polls.detail.best')"
                    data-testid="poll-best"
                  />
                  <UBadge
                    v-else-if="option.id === poll.confirmedOptionId"
                    color="success"
                    icon="i-lucide-check"
                    class="rounded-full"
                    :label="t('polls.status.confirmed')"
                  />
                </div>
              </div>

              <div class="flex flex-col gap-1.5">
                <div class="flex h-2 overflow-hidden rounded-full bg-elevated" aria-hidden="true">
                  <span
                    v-for="value in POLL_VOTES"
                    :key="value"
                    :class="VOTE_BAR[value]"
                    :style="{ width: share(option, value) }"
                  />
                </div>
                <p
                  class="flex flex-wrap gap-x-3 text-xs font-medium text-muted tabular-nums"
                  data-testid="poll-counts"
                >
                  <span class="inline-flex items-center gap-1">
                    <span class="size-2 rounded-full bg-success" aria-hidden="true" />{{
                      t('polls.detail.yesCount', { count: option.counts.yes })
                    }}
                  </span>
                  <span class="inline-flex items-center gap-1">
                    <span class="size-2 rounded-full bg-warning" aria-hidden="true" />{{
                      t('polls.detail.maybeCount', { count: option.counts.maybe })
                    }}
                  </span>
                  <span class="inline-flex items-center gap-1">
                    <span class="size-2 rounded-full bg-error" aria-hidden="true" />{{
                      t('polls.detail.noCount', { count: option.counts.no })
                    }}
                  </span>
                </p>
              </div>

              <div
                v-if="isOpen"
                role="group"
                :aria-label="t('polls.vote.group', { date: startLabel(option) })"
                class="grid grid-cols-3 gap-1 rounded-lg bg-elevated p-1"
              >
                <button
                  v-for="value in POLL_VOTES"
                  :key="value"
                  type="button"
                  class="flex min-h-11 items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 lg:min-h-9"
                  :class="
                    poll.myVotes[option.id] === value
                      ? 'bg-default text-highlighted shadow-xs'
                      : 'text-muted hover:text-highlighted'
                  "
                  :aria-pressed="poll.myVotes[option.id] === value"
                  :disabled="voting"
                  :data-testid="`vote-${value}`"
                  @click="vote(option, value)"
                >
                  <UIcon
                    :name="VOTE_ICONS[value]"
                    class="size-4"
                    :class="poll.myVotes[option.id] === value ? VOTE_TEXT[value] : ''"
                    aria-hidden="true"
                  />
                  {{ t(`polls.vote.${value}`) }}
                </button>
              </div>
              <ul
                v-if="option.votes.length"
                class="flex flex-wrap gap-1 md:hidden"
                data-testid="poll-voters"
              >
                <li v-for="voter in option.votes" :key="voter.userId">
                  <UBadge
                    :color="VOTE_COLORS[voter.vote]"
                    variant="subtle"
                    :icon="VOTE_ICONS[voter.vote]"
                    :label="`${voter.name}: ${t(`polls.vote.${voter.vote}`)}`"
                  />
                </li>
              </ul>
              <UButton
                v-if="isOpen && canManage"
                :color="option.id === poll.bestOptionId ? 'primary' : 'neutral'"
                :variant="option.id === poll.bestOptionId ? 'solid' : 'outline'"
                block
                icon="i-lucide-calendar-check"
                class="mt-auto"
                :label="t('polls.confirm.action')"
                data-testid="poll-confirm"
                @click="pending = { action: 'confirm', option }"
              />
            </li>
          </ul>
        </section>

        <section class="hidden md:block" aria-labelledby="poll-matrix-title">
          <h2
            id="poll-matrix-title"
            class="mb-3 font-heading text-lg font-semibold text-highlighted"
          >
            {{ t('polls.detail.matrix') }}
          </h2>
          <div class="surface-card overflow-x-auto">
            <table class="w-full text-left text-sm" data-testid="poll-matrix">
              <thead
                class="border-b border-default bg-muted text-xs tracking-wide text-muted uppercase"
              >
                <tr>
                  <th scope="col" class="px-4 py-2.5 font-semibold">
                    {{ t('polls.detail.member') }}
                  </th>
                  <th
                    v-for="option in poll.options"
                    :key="option.id"
                    scope="col"
                    class="px-4 py-2.5 font-semibold"
                  >
                    {{ startLabel(option) }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="row in memberRows" :key="row.userId" data-testid="poll-matrix-row">
                  <th scope="row" class="px-4 py-3 font-medium text-highlighted">
                    {{ row.name
                    }}<span v-if="row.userId === user?.id" class="font-normal text-muted">
                      ({{ t('common.you') }})</span
                    >
                  </th>
                  <td v-for="option in poll.options" :key="option.id" class="px-4 py-3">
                    <UBadge
                      v-if="voteOf(option, row.userId)"
                      :color="VOTE_COLORS[voteOf(option, row.userId)!]"
                      variant="subtle"
                      class="rounded-full"
                      :icon="VOTE_ICONS[voteOf(option, row.userId)!]"
                      :label="t(`polls.vote.${voteOf(option, row.userId)}`)"
                    />
                    <span v-else class="text-muted">{{ t('polls.detail.noVote') }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ConfirmDialog
        v-model:open="dialogOpen"
        :title="dialog.title"
        :description="dialog.description"
        :confirm-label="dialog.label"
        :loading="working"
        @confirm="runAction()"
      />
    </template>
  </div>
</template>
