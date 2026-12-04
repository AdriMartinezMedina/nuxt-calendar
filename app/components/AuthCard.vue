<script setup lang="ts">
defineProps<{ title: string; subtitle: string }>()
const { t } = useI18n()
const config = useRuntimeConfig()
</script>

<template>
  <div class="flex flex-col gap-6">
    <AppLogo class="self-center md:hidden" />
    <div>
      <h1 class="font-heading text-[1.75rem] leading-tight font-bold text-highlighted">
        {{ title }}
      </h1>
      <p class="mt-1.5 text-[15px] text-muted">{{ subtitle }}</p>
    </div>

    <div class="flex flex-col gap-5">
      <slot />
      <template v-if="config.public.googleEnabled">
        <USeparator :label="t('common.or')" />
        <UButton
          to="/api/auth/google"
          external
          block
          size="lg"
          color="neutral"
          variant="outline"
          icon="i-lucide-log-in"
        >
          {{ t('auth.google') }}
        </UButton>
      </template>
    </div>

    <div class="text-center text-sm text-muted">
      <slot name="footer" />
    </div>
  </div>
</template>
