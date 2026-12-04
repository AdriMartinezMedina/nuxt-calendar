<script setup lang="ts">
withDefaults(
  defineProps<{
    to?: string
    /** Clases del nombre (p. ej. para ocultarlo en móvil). */
    nameClass?: string
    /** Variante clara sobre fondo tinta (panel de acceso). */
    inverted?: boolean
  }>(),
  { to: '/', nameClass: '', inverted: false },
)
const { t } = useI18n()
</script>

<template>
  <NuxtLink
    :to="to"
    class="flex min-h-11 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    :aria-label="t('app.name')"
  >
    <span
      class="flex size-7 shrink-0 items-center justify-center rounded-lg"
      :class="inverted ? 'bg-stone-50 text-stone-900' : 'bg-inverted text-inverted'"
      aria-hidden="true"
    >
      <UIcon name="i-lucide-calendar-days" class="size-4" />
    </span>
    <span
      class="font-heading text-[17px] font-semibold"
      :class="[inverted ? 'text-stone-50' : 'text-highlighted', nameClass]"
    >
      {{ t('app.name') }}
    </span>
  </NuxtLink>
</template>
