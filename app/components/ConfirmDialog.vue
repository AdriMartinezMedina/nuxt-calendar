<script setup lang="ts">
defineProps<{
  title: string
  description?: string
  confirmLabel: string
  loading?: boolean
}>()
defineEmits<{ confirm: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
</script>

<template>
  <UModal v-model:open="open" :ui="BOTTOM_SHEET_UI" :title="title" :description="description">
    <template #footer>
      <div class="flex w-full justify-end gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center">
        <UButton color="neutral" variant="outline" :disabled="loading" @click="open = false">
          {{ t('common.cancel') }}
        </UButton>
        <UButton color="error" :loading="loading" @click="$emit('confirm')">
          {{ confirmLabel }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
