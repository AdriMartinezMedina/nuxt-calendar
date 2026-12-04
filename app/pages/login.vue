<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { buildLoginSchema, type LoginInput } from '~~/shared/schemas/auth'
import { safeRedirect } from '~~/shared/utils/security'

definePageMeta({ layout: 'auth', middleware: 'guest' })

const { t } = useI18n()
const route = useRoute()
const { fetch: refreshSession } = useUserSession()
const apiError = useApiError()
const demo = Boolean(useRuntimeConfig().public.demo)

const schema = computed(() => buildLoginSchema(t))
const state = reactive({ email: '', password: '' })
const loading = ref(false)
const error = ref(route.query.error ? t('errors.oauth_failed') : '')

const registerLink = computed(() => ({
  path: '/register',
  query: route.query.redirect ? { redirect: route.query.redirect } : {},
}))

function fillDemo() {
  state.email = 'ana@demo.dev'
  state.password = 'demo-calendar'
}

async function onSubmit({ data }: FormSubmitEvent<LoginInput>) {
  loading.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: data })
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
  <AuthCard :title="t('auth.login.title')" :subtitle="t('auth.login.subtitle')">
    <UForm :schema="schema" :state="state" class="flex flex-col gap-5" @submit="onSubmit">
      <div
        v-if="demo"
        role="note"
        class="flex items-center gap-3 rounded-lg border border-default bg-muted p-3"
        data-testid="demo-banner"
      >
        <UIcon name="i-lucide-info" class="size-5 shrink-0 text-muted" />
        <div class="min-w-0 flex-1 text-sm">
          <p class="font-semibold text-highlighted">{{ t('auth.demo.title') }}</p>
          <p class="truncate text-muted tabular-nums" :title="t('auth.demo.description')">
            {{ t('auth.demo.credentials') }}
          </p>
        </div>
        <UButton
          color="neutral"
          variant="outline"
          :label="t('auth.demo.fill')"
          @click="fillDemo"
        />
      </div>
      <UAlert v-if="error" color="error" variant="subtle" :title="error" role="alert" />
      <UFormField name="email" :label="t('auth.email')" required>
        <UInput v-model="state.email" type="email" autocomplete="email" class="w-full" />
      </UFormField>
      <UFormField name="password" :label="t('auth.password')" required>
        <UInput
          v-model="state.password"
          type="password"
          autocomplete="current-password"
          class="w-full"
        />
      </UFormField>
      <UButton type="submit" block size="xl" :loading="loading">{{
        t('auth.login.submit')
      }}</UButton>
    </UForm>

    <template #footer>
      {{ t('auth.login.noAccount') }}
      <ULink :to="registerLink" class="font-semibold text-highlighted underline-offset-4 hover:underline">{{
        t('nav.register')
      }}</ULink>
    </template>
  </AuthCard>
</template>
