<script setup lang="ts">
import type { ApiResponse, CalendarSummaryDTO } from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const { user } = useUserSession()
const apiError = useApiError()
const creating = ref(false)

const { data, pending, error, refresh } = await useFetch<ApiResponse<CalendarSummaryDTO[]>>(
  '/api/calendars',
  { key: CALENDARS_KEY },
)
const calendars = computed(() => data.value?.data ?? [])

async function onCreated(calendar: { id: string }) {
  await navigateTo(`/calendars/${calendar.id}`)
}
</script>

<template>
  <div>
    <AppPageHeader
      :eyebrow="user ? t('calendars.greeting', { name: user.name }) : undefined"
      :title="t('calendars.title')"
      :description="t('calendars.subtitle')"
    >
      <template #actions>
        <UButton
          icon="i-lucide-plus"
          class="max-sm:w-full max-sm:justify-center"
          @click="creating = true"
        >
          {{ t('calendars.new') }}
        </UButton>
      </template>
    </AppPageHeader>

    <AppErrorState v-if="error" :message="apiError(error)" @retry="refresh()" />
    <div v-else-if="pending" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
      <USkeleton v-for="n in 3" :key="n" class="h-48 rounded-xl" />
    </div>
    <AppEmptyState
      v-else-if="calendars.length === 0"
      icon="i-lucide-calendar-plus"
      :title="t('calendars.empty.title')"
      :description="t('calendars.empty.description')"
    >
      <UButton icon="i-lucide-plus" @click="creating = true">{{ t('calendars.new') }}</UButton>
    </AppEmptyState>
    <ul v-else class="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:gap-6">
      <li v-for="calendar in calendars" :key="calendar.id">
        <CalendarCard :calendar="calendar" />
      </li>
      <li>
        <button
          type="button"
          class="flex h-full min-h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-accented p-5 text-center transition hover:bg-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:min-h-48"
          @click="creating = true"
        >
          <span
            class="flex size-11 items-center justify-center rounded-full border border-default bg-default"
          >
            <UIcon name="i-lucide-plus" class="size-5 text-highlighted" />
          </span>
          <span class="font-semibold text-highlighted">{{ t('calendars.new') }}</span>
          <span class="text-sm text-muted">{{ t('calendars.newHint') }}</span>
        </button>
      </li>
    </ul>

    <CalendarCreateModal v-model:open="creating" @created="onCreated" />
  </div>
</template>
