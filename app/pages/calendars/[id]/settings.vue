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
      <CalendarHeader
        :calendar="calendar"
        section
        :title="t('calendar.settings')"
        :description="calendar.description ?? undefined"
      >
        <template #actions>
          <RoleBadge :role="calendar.role" />
        </template>
      </CalendarHeader>

      <div
        class="grid items-start gap-6"
        :class="isOwner ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''"
      >
        <div class="flex min-w-0 flex-col gap-6">
          <CalendarMembers
            :calendar-id="calendar.id"
            :members="members"
            :role="calendar.role"
            :current-user-id="user?.id ?? ''"
            @changed="refreshMembers()"
            @left="navigateTo('/calendars')"
          />
          <CalendarInvitations v-if="isOwner" :calendar-id="calendar.id" />
        </div>

        <div v-if="isOwner" class="flex min-w-0 flex-col gap-6">
          <UCard>
            <template #header>
              <h2 class="font-heading text-base font-semibold text-highlighted">
                {{ t('calendar.details') }}
              </h2>
            </template>
            <CalendarForm
              :initial="calendar"
              :submit-label="t('common.save')"
              :loading="saving"
              :error="saveError"
              @submit="save"
            />
          </UCard>

          <section
            class="flex flex-col items-start gap-3 rounded-xl border border-error/40 bg-error/5 p-4 sm:p-5"
            aria-labelledby="danger-zone-title"
          >
            <h2 id="danger-zone-title" class="font-heading text-base font-semibold text-error">
              {{ t('calendar.danger.title') }}
            </h2>
            <p class="text-sm text-default">{{ t('calendar.danger.description') }}</p>
            <UButton
              color="error"
              variant="outline"
              icon="i-lucide-trash-2"
              class="bg-default"
              @click="confirmDelete = true"
            >
              {{ t('calendar.deleteTitle') }}
            </UButton>
          </section>
        </div>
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
