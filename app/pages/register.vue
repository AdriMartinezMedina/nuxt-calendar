<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { buildRegisterSchema, type RegisterInput } from '~~/shared/schemas/auth'
import { safeRedirect } from '~~/shared/utils/security'

definePageMeta({ layout: 'auth', middleware: 'guest' })

const { t } = useI18n()
const route = useRoute()
const { fetch: refreshSession } = useUserSession()
const apiError = useApiError()

const schema = computed(() => buildRegisterSchema(t))
const state = reactive({ name: '', email: '', password: '' })
const loading = ref(false)
const error = ref('')

const loginLink = computed(() => ({
  path: '/login',
  query: route.query.redirect ? { redirect: route.query.redirect } : {},
}))

async function onSubmit({ data }: FormSubmitEvent<RegisterInput>) {
  loading.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/register', { method: 'POST', body: data })
    await refreshSession()
    await navigateTo(safeRedirect(route.query.redirect))
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AuthCard :title="t('auth.register.title')" :subtitle="t('auth.register.subtitle')">
    <UForm :schema="schema" :state="state" class="flex flex-col gap-5" @submit="onSubmit">
      <UAlert v-if="error" color="error" variant="subtle" :title="error" role="alert" />
      <UFormField name="name" :label="t('auth.name')" required>
        <UInput v-model="state.name" autocomplete="name" class="w-full" />
      </UFormField>
      <UFormField name="email" :label="t('auth.email')" required>
        <UInput v-model="state.email" type="email" autocomplete="email" class="w-full" />
      </UFormField>
      <UFormField name="password" :label="t('auth.password')" required>
        <UInput
          v-model="state.password"
          type="password"
          autocomplete="new-password"
          class="w-full"
        />
      </UFormField>
      <UButton type="submit" block size="xl" :loading="loading">{{
        t('auth.register.submit')
      }}</UButton>
    </UForm>

    <template #footer>
      {{ t('auth.register.hasAccount') }}
      <ULink
        :to="loginLink"
        class="font-semibold text-highlighted underline-offset-4 hover:underline"
        >{{ t('nav.login') }}</ULink
      >
    </template>
  </AuthCard>
</template>
