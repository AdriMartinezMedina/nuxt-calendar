<script setup lang="ts">
import type { ShiftBand } from '~~/shared/utils/shift-overlay'

/**
 * Píldora de turno: código de la plantilla sobre su color al 22 %, borde del color y un punto
 * con el color del miembro. La continuación de un nocturno va con borde discontinuo.
 * Con `barOnMobile`, en móvil se reduce a una barrita del color (rejilla del mes).
 */
const props = withDefaults(
  defineProps<{ band: ShiftBand; showName?: boolean; barOnMobile?: boolean }>(),
  {
    showName: false,
    barOnMobile: false,
  },
)

const style = computed(() => ({
  '--band': props.band.color,
  '--band-soft': `${props.band.color}38`,
  '--member': props.band.memberColor,
}))
</script>

<template>
  <span
    class="inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-md border border-(--band) bg-(--band-soft) px-1 text-[11px] leading-none font-semibold text-highlighted"
    :class="[
      band.continuation ? 'border-dashed opacity-60' : '',
      barOnMobile
        ? 'max-sm:h-1 max-sm:min-w-2 max-sm:flex-1 max-sm:rounded-full max-sm:border-0 max-sm:bg-(--band) max-sm:p-0'
        : '',
    ]"
    :style="style"
    :title="`${band.memberName}: ${band.templateName}`"
    :aria-label="`${band.memberName}: ${band.templateName}`"
    data-testid="shift-band"
    :data-code="band.code"
  >
    <span
      class="size-1.5 shrink-0 rounded-full bg-(--member)"
      :class="barOnMobile ? 'max-sm:hidden' : ''"
      aria-hidden="true"
    />
    <span :class="barOnMobile ? 'max-sm:hidden' : ''" aria-hidden="true"
      >{{ band.continuation ? '↳' : '' }}{{ band.code }}</span
    >
    <span
      v-if="showName"
      class="truncate font-medium text-default max-lg:hidden"
      aria-hidden="true"
      >{{ band.templateName }}</span
    >
  </span>
</template>
