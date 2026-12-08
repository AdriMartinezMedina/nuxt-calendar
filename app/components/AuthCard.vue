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
      <template v-if="config.public.googleEnabled || config.public.appleEnabled">
        <USeparator :label="t('common.or')" />
        <div class="flex flex-col gap-3">
          <UButton
            v-if="config.public.googleEnabled"
            to="/api/auth/google"
            external
            block
            size="lg"
            color="neutral"
            variant="outline"
            icon="i-lucide-chrome"
            data-testid="oauth-google"
          >
            {{ t('auth.google') }}
          </UButton>
          <UButton
            v-if="config.public.appleEnabled"
            to="/api/auth/apple"
            external
            block
            size="lg"
            color="neutral"
            variant="outline"
            icon="i-lucide-apple"
            data-testid="oauth-apple"
          >
            {{ t('auth.apple') }}
          </UButton>
        </div>
      </template>
    </div>

    <div class="text-center text-sm text-muted">
      <slot name="footer" />
    </div>
  </div>
</template>
