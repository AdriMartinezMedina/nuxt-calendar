<script setup lang="ts">
definePageMeta({ layout: 'auth', middleware: 'guest' })
const { t } = useI18n()
</script>

<template>
  <UCard>
    <div class="flex flex-col items-center gap-4 py-4 text-center">
      <UIcon name="i-lucide-calendar-days" class="size-12 text-primary" />
      <h1 class="text-2xl font-semibold text-highlighted">{{ t('home.title') }}</h1>
      <p class="text-muted">{{ t('home.subtitle') }}</p>
      <div class="flex w-full flex-col gap-2 sm:flex-row">
        <UButton to="/register" block>{{ t('nav.register') }}</UButton>
        <UButton to="/login" block color="neutral" variant="outline">{{ t('nav.login') }}</UButton>
      </div>
    </div>
  </UCard>
</template>
