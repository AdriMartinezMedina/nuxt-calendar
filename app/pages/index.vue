<script setup lang="ts">
definePageMeta({ layout: 'public', middleware: 'guest' })
const { t } = useI18n()

const features = [
  { key: 'shifts', icon: 'i-lucide-briefcase' },
  { key: 'overlap', icon: 'i-lucide-calendar-search' },
  { key: 'polls', icon: 'i-lucide-vote' },
] as const
</script>

<template>
  <div
    class="mx-auto grid w-full max-w-7xl gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-16 lg:px-8 lg:py-20"
  >
    <div class="flex flex-col gap-6">
      <span
        class="inline-flex items-center gap-2 self-start rounded-full border border-default bg-default px-3 py-1 text-xs font-medium text-muted"
      >
        <span class="size-1.5 rounded-full bg-success" />{{ t('home.eyebrow') }}
      </span>
      <h1
        class="font-heading text-[2.125rem] leading-[1.1] font-bold text-highlighted sm:text-5xl sm:leading-[1.08]"
      >
        {{ t('home.title') }}
      </h1>
      <p class="max-w-xl text-lg leading-7 text-default">{{ t('home.subtitle') }}</p>
      <div class="flex flex-col gap-2 sm:flex-row">
        <UButton to="/register" size="xl" class="justify-center">{{ t('nav.register') }}</UButton>
        <UButton to="/login" size="xl" color="neutral" variant="outline" class="justify-center">
          {{ t('nav.login') }}
        </UButton>
      </div>
      <ul class="mt-2 grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
        <li v-for="feature in features" :key="feature.key" class="flex gap-3">
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-lg border border-default bg-default"
          >
            <UIcon :name="feature.icon" class="size-5 text-highlighted" />
          </span>
          <span>
            <span class="block text-[15px] font-semibold text-highlighted">
              {{ t(`home.features.${feature.key}.title`) }}
            </span>
            <span class="block text-sm text-muted">
              {{ t(`home.features.${feature.key}.description`) }}
            </span>
          </span>
        </li>
      </ul>
    </div>
    <LandingMonthPreview />
  </div>
</template>
