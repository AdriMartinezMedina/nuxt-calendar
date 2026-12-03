<script setup lang="ts">
defineProps<{ title: string; subtitle: string }>()
const { t } = useI18n()
const config = useRuntimeConfig()
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex items-center gap-2 text-primary">
        <UIcon name="i-lucide-calendar-days" class="size-6" />
        <span class="font-semibold">{{ t('app.name') }}</span>
      </div>
      <h1 class="mt-3 text-xl font-semibold text-highlighted">{{ title }}</h1>
      <p class="text-sm text-muted">{{ subtitle }}</p>
    </template>

    <div class="flex flex-col gap-4">
      <slot />
      <template v-if="config.public.googleEnabled">
        <USeparator :label="t('common.or')" />
        <UButton
          to="/api/auth/google"
          external
          block
          color="neutral"
          variant="outline"
          icon="i-lucide-log-in"
        >
          {{ t('auth.google') }}
        </UButton>
      </template>
    </div>

    <template #footer>
      <slot name="footer" />
    </template>
  </UCard>
</template>
