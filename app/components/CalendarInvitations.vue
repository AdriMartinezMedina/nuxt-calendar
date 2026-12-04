<script setup lang="ts">
import type { ApiResponse, InvitationDTO } from '~~/shared/types/api'
import { buildInvitationSchema } from '~~/shared/schemas/calendar'
import type { FormSubmitEvent } from '@nuxt/ui'
import type { InvitationInput } from '~~/shared/schemas/calendar'

const props = defineProps<{ calendarId: string }>()
const { t, locale } = useI18n()
const toast = useToast()
const apiError = useApiError()
const origin = useRequestURL().origin

const { data, refresh } = await useFetch<ApiResponse<InvitationDTO[]>>(
  () => `/api/calendars/${props.calendarId}/invitations`,
)
const invitations = computed(() => data.value?.data ?? [])

const schema = computed(() => buildInvitationSchema(t))
const state = reactive({ role: 'viewer' as 'editor' | 'viewer', email: '' })
const roleItems = computed(() => [
  { label: t('roles.editor'), value: 'editor' },
  { label: t('roles.viewer'), value: 'viewer' },
])
const loading = ref(false)
const error = ref('')

const linkFor = (invitation: InvitationDTO) => `${origin}/join/${invitation.token}`

async function create({ data: input }: FormSubmitEvent<InvitationInput>) {
  loading.value = true
  error.value = ''
  try {
    await $fetch(`/api/calendars/${props.calendarId}/invitations`, { method: 'POST', body: input })
    state.email = ''
    toast.add({ title: t('calendar.invitations.created'), color: 'success' })
    await refresh()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}

async function revoke(invitation: InvitationDTO) {
  try {
    await $fetch(`/api/calendars/${props.calendarId}/invitations/${invitation.id}`, {
      method: 'DELETE',
    })
    await refresh()
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  }
}

async function copy(invitation: InvitationDTO) {
  await navigator.clipboard.writeText(linkFor(invitation))
  toast.add({ title: t('common.copied'), color: 'success' })
}
</script>

<template>
  <UCard>
    <template #header>
      <h2 class="font-heading text-base font-semibold text-highlighted">
        {{ t('calendar.invitations.title') }}
      </h2>
      <p class="mt-0.5 text-sm text-muted">{{ t('calendar.invitations.description') }}</p>
    </template>

    <UForm :schema="schema" :state="state" class="flex flex-col gap-4" @submit="create">
      <UAlert v-if="error" color="error" variant="subtle" :title="error" role="alert" />
      <div class="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <UFormField name="role" :label="t('common.role')">
          <USelect v-model="state.role" :items="roleItems" class="w-full" />
        </UFormField>
        <UFormField name="email" :label="t('calendar.invitations.emailOptional')">
          <UInput v-model="state.email" type="email" class="w-full" />
        </UFormField>
      </div>
      <div class="flex justify-end">
        <UButton type="submit" icon="i-lucide-link" :loading="loading">
          {{ t('calendar.invitations.create') }}
        </UButton>
      </div>
    </UForm>

    <p v-if="invitations.length === 0" class="mt-4 text-sm text-muted">
      {{ t('calendar.invitations.empty') }}
    </p>
    <ul v-else class="mt-4 divide-y divide-default">
      <li
        v-for="invitation in invitations"
        :key="invitation.id"
        class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
        data-testid="invitation-row"
      >
        <div class="min-w-0 text-sm">
          <UBadge :label="t(`roles.${invitation.role}`)" color="neutral" variant="subtle" />
          <p class="mt-1 truncate text-muted" data-testid="invitation-link">
            {{ linkFor(invitation) }}
          </p>
          <p class="text-xs text-dimmed">
            {{
              t('calendar.invitations.expires', { date: formatDate(invitation.expiresAt, locale) })
            }}
            <template v-if="invitation.email">
              · {{ t('calendar.invitations.forEmail', { email: invitation.email }) }}
            </template>
          </p>
        </div>
        <div class="flex gap-2">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-copy"
            @click="copy(invitation)"
          >
            {{ t('common.copy') }}
          </UButton>
          <UButton
            size="sm"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            @click="revoke(invitation)"
          >
            {{ t('calendar.invitations.revoke') }}
          </UButton>
        </div>
      </li>
    </ul>
  </UCard>
</template>
