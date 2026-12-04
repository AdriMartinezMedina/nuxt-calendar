<script setup lang="ts">
/** Cuadrado del color del calendario con su inicial en tinta (pasa AA sobre todos los colores). */
withDefaults(defineProps<{ name: string; color: string; size?: 'sm' | 'md' | 'lg' }>(), {
  size: 'md',
})

const SIZES = {
  sm: 'size-6 rounded-md text-xs',
  md: 'size-11 rounded-[10px] text-lg',
  lg: 'size-16 rounded-xl text-2xl',
} as const
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center font-heading font-bold text-stone-900 uppercase"
    :class="SIZES[size]"
    :style="{ backgroundColor: color }"
    aria-hidden="true"
    >{{ initialOf(name) }}</span
  >
</template>
