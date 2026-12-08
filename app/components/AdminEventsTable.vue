<script setup lang="ts">
import { ADMIN_EVENTS_DEFAULT_LIMIT } from '~~/shared/constants'
import type { AdminCalendarDTO, AdminEventsPageDTO } from '~~/shared/types/api'

const props = defineProps<{ query: string; calendars: AdminCalendarDTO[] }>()
const calendarId = defineModel<string | null>('calendar', { default: null })

const { t, locale } = useI18n()
const apiError = useApiError()

type When = 'upcoming' | 'past' | 'all'
const when = ref<When>('upcoming')
const whenItems = computed(() =>
  (['upcoming', 'past', 'all'] as const).map((value) => ({
    value,
    label: t(`admin.events.when_${value}`),
  })),
)

// La búsqueda va al servidor: se espera a que se deje de escribir.
const search = ref(props.query)
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.query,
  (value) => {
    clearTimeout(timer)
    timer = setTimeout(() => (search.value = value), 250)
  },
)
onBeforeUnmount(() => clearTimeout(timer))

const limit = ref(ADMIN_EVENTS_DEFAULT_LIMIT)
watch([search, when, calendarId], () => (limit.value = ADMIN_EVENTS_DEFAULT_LIMIT))

const { data, pending, error, refresh } = useFetch<AdminEventsPageDTO>('/api/admin/events', {
  query: computed(() => ({
    q: search.value.trim() || undefined,
    when: when.value,
    calendarId: calendarId.value || undefined,
    limit: limit.value,
  })),
})
const events = computed(() => data.value?.data ?? [])
const total = computed(() => data.value?.total ?? 0)
const calendarName = computed(
  () => props.calendars.find((c) => c.id === calendarId.value)?.name ?? '',
)
</script>

<template>
  <div>
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <USelect
        v-model="when"
        :items="whenItems"
        :aria-label="t('admin.events.filter')"
        class="w-40"
        data-testid="admin-events-when"
      />
      <UBadge
        v-if="calendarId"
        color="neutral"
        variant="subtle"
        size="lg"
        class="max-w-full gap-1 rounded-md"
      >
        <span class="truncate">{{ t('admin.events.calendarFilter', { name: calendarName }) }}</span>
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="link"
          size="xs"
          class="min-h-0 p-0"
          :aria-label="t('admin.events.clearFilter')"
          data-testid="admin-events-clear-calendar"
          @click="calendarId = null"
        />
      </UBadge>
      <p v-if="data" class="ml-auto text-xs font-medium text-muted tabular-nums">
        {{ t('admin.events.count', { shown: events.length, total }) }}
      </p>
    </div>

    <AppErrorState v-if="error" :message="apiError(error)" @retry="refresh()" />
    <div v-else-if="pending && !data" class="space-y-2">
      <USkeleton v-for="n in 5" :key="n" class="h-11 rounded-lg" />
    </div>
    <AppEmptyState
      v-else-if="events.length === 0"
      icon="i-lucide-calendar-x"
      :title="t('admin.events.empty')"
    />
    <template v-else>
      <div
        role="region"
        :aria-label="t('admin.tabs.events')"
        tabindex="0"
        class="relative overflow-x-auto rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary border border-default bg-default shadow-xs dark:shadow-none"
      >
        <table class="w-full min-w-190 border-collapse text-sm" data-testid="admin-events-table">
          <thead class="bg-elevated/50 text-xs text-muted">
            <tr>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.events.event') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.events.calendar') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.events.author') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.events.when') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.events.category') }}
              </th>
              <th scope="col" class="px-4 py-2.5 text-left font-medium">
                {{ t('admin.events.repeats') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="event in events"
              :key="event.id"
              class="border-t border-default hover:bg-elevated/40"
              data-testid="admin-event-row"
            >
              <td class="max-w-72 px-4 py-2.5"><AdminEventRow :event="event" /></td>
              <td class="px-4 py-2.5 text-default">{{ event.calendar.name }}</td>
              <td class="px-4 py-2.5 text-default">{{ event.createdBy.name || '—' }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap text-muted tabular-nums">
                {{ formatEventWhen(event, locale) }}
              </td>
              <td class="px-4 py-2.5 text-default">
                {{ event.masked ? '—' : t(`events.categories.${event.category}`) }}
              </td>
              <td class="px-4 py-2.5 text-muted">
                {{
                  event.recurrence
                    ? t(`events.recurrence.${event.recurrence}`)
                    : t('admin.events.noRepeat')
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="events.length < total" class="mt-4 flex justify-center">
        <UButton
          color="neutral"
          variant="outline"
          :loading="pending"
          data-testid="admin-events-more"
          @click="limit += ADMIN_EVENTS_DEFAULT_LIMIT"
        >
          {{ t('admin.events.loadMore') }}
        </UButton>
      </div>
    </template>
  </div>
</template>
