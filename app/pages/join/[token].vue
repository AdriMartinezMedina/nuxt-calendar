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
const permissions = computed(() =>
  invitation.value?.role === 'editor'
    ? ['edit', 'see', 'vote', 'availability']
    : ['see', 'vote', 'availability'],
)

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
  <div class="mx-auto max-w-110 sm:pt-6 lg:pt-10">
    <section
      v-if="error"
      class="surface-card flex flex-col items-center gap-4 p-6 text-center sm:p-8"
    >
      <span class="flex size-16 items-center justify-center rounded-full bg-elevated">
        <UIcon name="i-lucide-link-2-off" class="size-7 text-muted" />
      </span>
      <h1 class="font-heading text-2xl font-bold text-highlighted">{{ t('join.invalid') }}</h1>
      <p class="text-sm text-muted">{{ t('join.invalidHint') }}</p>
      <UButton to="/calendars" block>{{ t('nav.calendars') }}</UButton>
    </section>

    <section v-else-if="invitation" class="surface-card flex flex-col gap-6 p-6 sm:p-8">
      <div class="flex flex-col items-center gap-2 text-center">
        <CalendarAvatar :name="invitation.calendarName" color="#d6d3d1" size="lg" class="mb-2" />
        <p class="text-xs font-semibold tracking-wider text-muted uppercase">
          {{ t('join.eyebrow') }}
        </p>
        <h1 class="font-heading text-2xl leading-tight font-bold text-highlighted">
          {{ t('join.heading', { name: invitation.calendarName }) }}
        </h1>
        <p class="text-sm text-muted">
          {{
            t('join.description', {
              name: invitation.calendarName,
              role: t(`roles.${invitation.role}`).toLowerCase(),
            })
          }}
        </p>
        <RoleBadge :role="invitation.role" class="mt-1" />
      </div>

      <ul class="flex flex-col gap-2.5 border-t border-default pt-5 text-sm text-default">
        <li v-for="item in permissions" :key="item" class="flex gap-2.5">
          <UIcon name="i-lucide-circle-check" class="mt-0.5 size-4 shrink-0 text-success" />
          {{ t(`join.perms.${item}`) }}
        </li>
      </ul>

      <UAlert v-if="joinError" color="error" variant="subtle" :title="joinError" role="alert" />
      <div class="flex flex-col gap-2">
        <UButton block size="xl" :loading="joining" @click="accept">{{ t('join.accept') }}</UButton>
        <UButton to="/calendars" block color="neutral" variant="ghost">{{
          t('join.later')
        }}</UButton>
      </div>
    </section>
  </div>
</template>
