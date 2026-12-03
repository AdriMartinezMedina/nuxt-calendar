<script setup lang="ts">
import type { ApiResponse, CalendarSummaryDTO } from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const apiError = useApiError()
const creating = ref(false)

const { data, pending, error, refresh } =
  await useFetch<ApiResponse<CalendarSummaryDTO[]>>('/api/calendars')
const calendars = computed(() => data.value?.data ?? [])

async function onCreated(calendar: { id: string }) {
  await navigateTo(`/calendars/${calendar.id}`)
}
</script>

<template>
  <div>
    <AppPageHeader :title="t('calendars.title')" :description="t('calendars.subtitle')">
      <template #actions>
        <UButton icon="i-lucide-plus" @click="creating = true">{{ t('calendars.new') }}</UButton>
      </template>
    </AppPageHeader>

    <AppErrorState v-if="error" :message="apiError(error)" @retry="refresh()" />
    <div v-else-if="pending" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 3" :key="n" class="h-28" />
    </div>
    <AppEmptyState
      v-else-if="calendars.length === 0"
      icon="i-lucide-calendar-plus"
      :title="t('calendars.empty.title')"
      :description="t('calendars.empty.description')"
    >
      <UButton icon="i-lucide-plus" @click="creating = true">{{ t('calendars.new') }}</UButton>
    </AppEmptyState>
    <ul v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="calendar in calendars" :key="calendar.id">
        <CalendarCard :calendar="calendar" />
      </li>
    </ul>

    <CalendarCreateModal v-model:open="creating" @created="onCreated" />
  </div>
</template>
