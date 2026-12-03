<script setup lang="ts">
import type { CalendarInput } from '~~/shared/schemas/calendar'
import type { ApiResponse, CalendarDetailDTO, MemberDTO } from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const apiError = useApiError()
const { user } = useUserSession()

const id = computed(() => route.params.id as string)
const {
  data: calendarData,
  error,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const { data: membersData, refresh: refreshMembers } = await useFetch<ApiResponse<MemberDTO[]>>(
  () => `/api/calendars/${id.value}/members`,
)

const calendar = computed(() => calendarData.value?.data)
const members = computed(() => membersData.value?.data ?? [])
const isOwner = computed(() => calendar.value?.role === 'owner')

const saving = ref(false)
const saveError = ref('')
const deleting = ref(false)
const confirmDelete = ref(false)

async function save(values: CalendarInput) {
  saving.value = true
  saveError.value = ''
  try {
    await $fetch(`/api/calendars/${id.value}`, { method: 'PATCH', body: values })
    toast.add({ title: t('calendar.saved'), color: 'success' })
    await refreshCalendar()
  } catch (e) {
    saveError.value = apiError(e)
  } finally {
    saving.value = false
  }
}

async function remove() {
  deleting.value = true
  try {
    await $fetch(`/api/calendars/${id.value}`, { method: 'DELETE' })
    await navigateTo('/calendars')
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
    confirmDelete.value = false
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <AppPageHeader
        :title="calendar.name"
        :description="calendar.description ?? undefined"
        :back-to="`/calendars/${calendar.id}`"
        :back-label="t('calendar.backToCalendar')"
      >
        <template #actions>
          <UBadge :label="t(`roles.${calendar.role}`)" color="neutral" variant="subtle" />
        </template>
      </AppPageHeader>

      <div class="flex flex-col gap-6">
        <CalendarMembers
          :calendar-id="calendar.id"
          :members="members"
          :role="calendar.role"
          :current-user-id="user?.id ?? ''"
          @changed="refreshMembers()"
          @left="navigateTo('/calendars')"
        />
        <CalendarInvitations v-if="isOwner" :calendar-id="calendar.id" />

        <UCard v-if="isOwner">
          <template #header>
            <h2 class="font-medium text-highlighted">{{ t('calendar.settings') }}</h2>
          </template>
          <CalendarForm
            :initial="calendar"
            :submit-label="t('common.save')"
            :loading="saving"
            :error="saveError"
            @submit="save"
          />
          <template #footer>
            <UButton
              color="error"
              variant="outline"
              icon="i-lucide-trash-2"
              @click="confirmDelete = true"
            >
              {{ t('calendar.deleteTitle') }}
            </UButton>
          </template>
        </UCard>
      </div>

      <ConfirmDialog
        v-model:open="confirmDelete"
        :title="t('calendar.deleteTitle')"
        :description="t('calendar.deleteConfirm')"
        :confirm-label="t('common.delete')"
        :loading="deleting"
        @confirm="remove"
      />
    </template>
  </div>
</template>
