<script setup lang="ts">
const { t } = useI18n()
const online = ref(true)

function update() {
  online.value = navigator.onLine
}

onMounted(() => {
  update()
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
})
onBeforeUnmount(() => {
  window.removeEventListener('online', update)
  window.removeEventListener('offline', update)
})
</script>

<template>
  <div
    v-if="!online"
    role="status"
    class="border-b border-warning bg-warning/10 px-4 py-2 text-center text-sm text-highlighted"
    data-testid="offline-banner"
  >
    {{ t('pwa.offline') }}
  </div>
</template>
