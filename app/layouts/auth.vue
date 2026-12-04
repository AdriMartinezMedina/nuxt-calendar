<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <div
    class="grid min-h-dvh bg-default md:grid-cols-[22.5rem_minmax(0,1fr)] lg:grid-cols-[40rem_minmax(0,1fr)]"
  >
    <aside
      class="hidden flex-col justify-between gap-10 bg-stone-900 p-8 text-stone-50 md:flex lg:p-12 dark:border-r dark:border-stone-800 dark:bg-stone-950"
    >
      <AppLogo inverted />
      <div class="flex flex-col gap-8">
        <p class="font-heading text-[1.875rem] leading-tight font-semibold lg:text-[2.5rem]">
          {{ t('auth.panel.tagline') }}
        </p>
        <AuthWeekPreview />
      </div>
      <p class="text-sm text-stone-400">{{ t('auth.panel.footer') }}</p>
    </aside>
    <main class="flex items-center justify-center px-4 py-10 sm:px-8">
      <div class="w-full max-w-100">
        <slot />
      </div>
    </main>
  </div>
</template>
