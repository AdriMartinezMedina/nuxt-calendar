<script setup lang="ts">
import { EVENT_PALETTE } from '~~/shared/constants'

/**
 * Selector de color: muestras de la paleta, un color libre (selector nativo del sistema) y,
 * opcionalmente, «Predeterminado» (`null`).
 */
const props = withDefaults(
  defineProps<{
    colors?: readonly string[]
    /** Texto del botón que deja el color sin fijar; sin él no se ofrece la opción. */
    defaultLabel?: string
    /** Color que representa «Predeterminado» (para pintar su muestra). */
    defaultColor?: string
    name?: string
  }>(),
  { colors: () => EVENT_PALETTE, defaultLabel: undefined, defaultColor: undefined, name: 'color' },
)
const model = defineModel<string | null>({ required: true })
const { t } = useI18n()

const isCustom = computed(
  () => model.value !== null && !props.colors.some((c) => c === model.value?.toLowerCase()),
)
</script>

<template>
  <div class="flex flex-wrap items-center gap-2" :data-testid="`${name}-picker`">
    <button
      v-if="defaultLabel"
      type="button"
      class="inline-flex h-8 items-center gap-1.5 rounded-full border border-accented px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :class="model === null ? 'border-inverted bg-inverted text-inverted' : 'text-highlighted'"
      :aria-pressed="model === null"
      @click="model = null"
    >
      <span
        v-if="defaultColor"
        class="size-3 rounded-full ring-1 ring-white/40"
        :style="{ backgroundColor: defaultColor }"
        aria-hidden="true"
      />
      {{ defaultLabel }}
    </button>
    <button
      v-for="color in colors"
      :key="color"
      type="button"
      class="size-8 rounded-full ring-offset-2 ring-offset-(--ui-bg) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      :class="model?.toLowerCase() === color ? 'ring-2 ring-inverted' : ''"
      :style="{ backgroundColor: color }"
      :aria-label="color"
      :aria-pressed="model?.toLowerCase() === color"
      @click="model = color"
    />
    <label
      class="relative inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-dashed border-accented ring-offset-2 ring-offset-(--ui-bg) focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-primary"
      :class="isCustom ? 'border-solid ring-2 ring-inverted' : ''"
      :style="isCustom ? { backgroundColor: model ?? undefined } : undefined"
      :title="t('common.customColor')"
    >
      <UIcon v-if="!isCustom" name="i-lucide-pipette" class="size-4 text-muted" />
      <span class="sr-only">{{ t('common.customColor') }}</span>
      <input
        type="color"
        class="absolute inset-0 size-full cursor-pointer opacity-0"
        :value="model ?? defaultColor ?? colors[0]"
        :data-testid="`${name}-custom`"
        @input="model = ($event.target as HTMLInputElement).value"
      >
    </label>
  </div>
</template>
