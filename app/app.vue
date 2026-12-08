<script setup lang="ts">
import { surfaceTint } from '~~/shared/utils/preferences'

const { preferences } = usePreferences()

// Fondo personalizado: matiz e intensidad del color elegido, como variables CSS de <html>.
const tintStyle = computed(() => {
  const { surface, surfaceColor } = preferences.value
  if (surface !== 'custom' || !surfaceColor) return undefined
  const { hue, strength } = surfaceTint(surfaceColor)
  return `--tint-h: ${hue}; --tint-k: ${strength}`
})

// El tema elegido se pinta como atributos de <html> desde el servidor: sin parpadeo al cargar.
useHead({
  htmlAttrs: {
    'data-accent': () => preferences.value.accent,
    // Sin color elegido, «personalizado» se ve como el fondo por defecto.
    'data-surface': () =>
      preferences.value.surface === 'custom' && !preferences.value.surfaceColor
        ? 'warm'
        : preferences.value.surface,
    style: () => tintStyle.value,
  },
})
</script>

<template>
  <UApp>
    <NuxtPwaManifest />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
