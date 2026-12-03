<script setup lang="ts">
import type { ApiResponse, InvitationPreviewDTO } from '~~/shared/types/api'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const apiError = useApiError()
const token = computed(() => route.params.token as string)

const { data, error } = await useFetch<ApiResponse<InvitationPreviewDTO>>(
  () => `/api/invitations/${encodeURIComponent(token.value)}`,
)
const invitation = computed(() => data.value?.data)

const joining = ref(false)
const joinError = ref('')

async function accept() {
  joining.value = true
  joinError.value = ''
  try {
    const { data: result } = await $fetch<ApiResponse<{ calendarId: string }>>(
      `/api/invitations/${encodeURIComponent(token.value)}/accept`,
      { method: 'POST' },
    )
    await navigateTo(`/calendars/${result.calendarId}`)
  } catch (e) {
    joinError.value = apiError(e)
  } finally {
    joining.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <AppPageHeader :title="t('join.title')" />
    <AppEmptyState v-if="error" icon="i-lucide-link-2-off" :title="t('join.invalid')">
      <UButton to="/calendars" variant="outline" color="neutral">{{ t('nav.calendars') }}</UButton>
    </AppEmptyState>
    <UCard v-else-if="invitation">
      <div class="flex flex-col gap-4">
        <p>
          {{
            t('join.description', {
              name: invitation.calendarName,
              role: t(`roles.${invitation.role}`).toLowerCase(),
            })
          }}
        </p>
        <UAlert v-if="joinError" color="error" variant="subtle" :title="joinError" role="alert" />
        <UButton block :loading="joining" @click="accept">{{ t('join.accept') }}</UButton>
      </div>
    </UCard>
  </div>
</template>
