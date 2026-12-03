<script setup lang="ts">
defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <UAlert
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    :title="message"
    :actions="[
      {
        label: t('common.retry'),
        color: 'error',
        variant: 'outline',
        onClick: () => $emit('retry'),
      },
    ]"
  />
</template>
