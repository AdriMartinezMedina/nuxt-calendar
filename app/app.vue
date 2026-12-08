<script setup lang="ts">
const { preferences } = usePreferences()

// El tema elegido se pinta como atributos de <html> desde el servidor: sin parpadeo al cargar.
useHead({
  htmlAttrs: {
    'data-accent': () => preferences.value.accent,
    'data-surface': () => preferences.value.surface,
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
