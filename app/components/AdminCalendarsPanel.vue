<script setup lang="ts">
import type { AdminCalendarDetailDTO, AdminCalendarDTO, ApiResponse } from '~~/shared/types/api'

const props = defineProps<{ calendars: AdminCalendarDTO[]; query: string }>()
const selectedId = defineModel<string | null>('selected', { default: null })
defineEmits<{ showEvents: [calendarId: string] }>()

const { t, locale } = useI18n()
const apiError = useApiError()

const filtered = computed(() => {
  const q = props.query.trim().toLowerCase()
  if (!q) return props.calendars
  return props.calendars.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.members.some((m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)),
  )
})

const MAX_AVATARS = 4

const requestFetch = useRequestFetch()
// Sin calendario elegido no se pide nada; la clave cambia con la selección.
const {
  data: detail,
  pending: loadingDetail,
  error: detailError,
  refresh: refreshDetail,
} = useAsyncData(
  () => `admin-calendar-${selectedId.value ?? 'none'}`,
  async () =>
    selectedId.value
      ? (
          await requestFetch<ApiResponse<AdminCalendarDetailDTO>>(
            `/api/admin/calendars/${selectedId.value}`,
          )
        ).data
      : null,
)
const calendar = computed(() =>
  selectedId.value && detail.value?.id === selectedId.value ? detail.value : null,
)
const hasUpcoming = computed(
  () => calendar.value?.events.some((e) => new Date(e.endsAt).getTime() > Date.now()) ?? false,
)
</script>

<template>
  <div class="flex flex-wrap items-start gap-4">
    <div class="min-w-0 flex-[999_1_560px]">
      <AppEmptyState
        v-if="filtered.length === 0"
        icon="i-lucide-calendar-search"
        :title="t(calendars.length === 0 ? 'admin.calendars.none' : 'admin.calendars.empty')"
      />
      <div
        v-else
        role="region"
        :aria-label="t('admin.tabs.calendars')"
        tabindex="0"
        class="relative overflow-x-auto rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary border border-default bg-default shadow-xs dark:shadow-none"
      >
        <table class="w-full min-w-140 border-collapse text-sm" data-testid="admin-calendars-table">
          <thead class="bg-elevated/50 text-xs text-muted">
            <tr>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.calendars.calendar') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.calendars.owner') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.calendars.members') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-right font-medium">
                {{ t('admin.calendars.events') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.calendars.created') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="cal in filtered"
              :key="cal.id"
              class="border-t border-default hover:bg-elevated/40"
              :class="{ 'bg-elevated/60': cal.id === selectedId }"
              data-testid="admin-calendar-row"
            >
              <td class="px-4 py-2.5">
                <button
                  type="button"
                  class="max-w-64 truncate rounded-sm text-left font-semibold text-highlighted underline decoration-accented underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  :aria-pressed="cal.id === selectedId"
                  data-testid="admin-calendar-open"
                  @click="selectedId = cal.id === selectedId ? null : cal.id"
                >
                  {{ cal.name }}
                </button>
              </td>
              <td class="px-4 py-2.5 text-default">{{ cal.createdBy.name }}</td>
              <td class="px-4 py-2.5">
                <div class="flex items-center">
                  <span
                    v-for="(member, index) in cal.members.slice(0, MAX_AVATARS)"
                    :key="member.userId"
                    class="rounded-full ring-2 ring-(--ui-bg)"
                    :class="{ '-ml-1.5': index > 0 }"
                  >
                    <MemberAvatar :name="member.name" :color="member.color" size="sm" />
                  </span>
                  <span
                    v-if="cal.members.length > MAX_AVATARS"
                    class="ml-1.5 text-xs font-medium text-muted"
                  >
                    +{{ cal.members.length - MAX_AVATARS }}
                  </span>
                  <span class="sr-only">{{ cal.members.map((m) => m.name).join(', ') }}</span>
                </div>
              </td>
              <td class="px-4 py-2.5 text-right text-highlighted tabular-nums">
                {{ cal.eventCount }}
              </td>
              <td class="px-4 py-2.5 whitespace-nowrap text-muted tabular-nums">
                {{ formatDate(cal.createdAt, locale) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <aside
      :aria-label="t('admin.calendars.detail')"
      class="min-w-0 flex-[1_1_320px] rounded-xl border border-default bg-default p-4 shadow-xs dark:shadow-none"
      data-testid="admin-calendar-detail"
    >
      <p v-if="!selectedId" class="text-sm text-muted">{{ t('admin.calendars.select') }}</p>
      <AppErrorState
        v-else-if="detailError"
        :message="apiError(detailError)"
        @retry="refreshDetail()"
      />
      <div v-else-if="loadingDetail && !calendar" class="space-y-3">
        <USkeleton class="h-6 w-1/2" />
        <USkeleton class="h-4 w-3/4" />
        <USkeleton v-for="n in 3" :key="n" class="h-8" />
      </div>
      <template v-else-if="calendar">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h2 class="font-heading text-lg font-semibold break-words text-highlighted">
              {{ calendar.name }}
            </h2>
            <p v-if="calendar.description" class="mt-0.5 text-[13px] text-muted">
              {{ calendar.description }}
            </p>
          </div>
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('admin.calendars.close')"
            @click="selectedId = null"
          />
        </div>
        <p class="mt-2 text-xs font-medium text-muted">
          {{
            t(
              'admin.calendars.invitations',
              { n: calendar.pendingInvitations },
              calendar.pendingInvitations,
            )
          }}
          ·
          {{ t('admin.calendars.polls', { n: calendar.openPolls }, calendar.openPolls) }}
        </p>

        <h3 class="mt-4 mb-2 text-xs font-medium text-muted">
          {{ t('admin.calendars.membersTitle', { n: calendar.members.length }) }}
        </h3>
        <ul class="space-y-2">
          <li
            v-for="member in calendar.members"
            :key="member.userId"
            class="flex items-center gap-2.5"
            data-testid="admin-member"
          >
            <MemberAvatar :name="member.name" :color="member.color" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-highlighted">{{ member.name }}</p>
              <p class="truncate text-xs text-muted">{{ member.email }}</p>
            </div>
            <RoleBadge :role="member.role" />
          </li>
        </ul>

        <h3 class="mt-4 mb-2 text-xs font-medium text-muted">
          {{ t(hasUpcoming ? 'admin.calendars.eventsTitle' : 'admin.calendars.recentEvents') }}
        </h3>
        <p v-if="calendar.events.length === 0" class="text-sm text-muted">
          {{ t('admin.calendars.noEvents') }}
        </p>
        <ul v-else class="space-y-1.5">
          <li
            v-for="event in calendar.events"
            :key="event.id"
            class="flex min-w-0 flex-col text-sm"
            data-testid="admin-calendar-event"
          >
            <AdminEventRow :event="event" />
            <span class="pl-4 text-xs text-muted tabular-nums">
              {{ formatEventWhen(event, locale) }}
            </span>
          </li>
        </ul>
        <UButton
          class="mt-3"
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-list"
          @click="$emit('showEvents', calendar.id)"
        >
          {{ t('admin.calendars.viewEvents') }}
        </UButton>
      </template>
    </aside>
  </div>
</template>
