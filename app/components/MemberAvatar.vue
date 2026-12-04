<script setup lang="ts">
/**
 * Avatar de un miembro: inicial en tinta sobre su color al 18 % con un anillo del color.
 * Así el texto cumple el contraste con cualquier color de miembro (ámbar y verde incluidos).
 */
const props = withDefaults(
  defineProps<{
    name: string
    color?: string
    size?: 'xs' | 'sm' | 'md' | 'lg'
    /** Miembro pendiente (p. ej. aún no ha votado): anillo discontinuo. */
    pending?: boolean
  }>(),
  { color: '#78716c', size: 'md', pending: false },
)

const SIZES = {
  xs: 'size-5 text-[10px]',
  sm: 'size-6 text-[11px]',
  md: 'size-8 text-xs',
  lg: 'size-10 text-sm',
} as const

const style = computed(() =>
  props.pending
    ? undefined
    : { backgroundColor: `${props.color}2e`, boxShadow: `inset 0 0 0 2px ${props.color}` },
)
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-full font-semibold uppercase"
    :class="[
      SIZES[size],
      pending
        ? 'border-[1.5px] border-dashed border-accented text-muted'
        : 'text-highlighted',
    ]"
    :style="style"
    aria-hidden="true"
    data-testid="member-avatar"
    >{{ initialOf(name) }}</span
  >
</template>
