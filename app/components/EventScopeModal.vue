<script setup lang="ts">
import { RECURRENCE_SCOPES } from '~~/shared/constants'
import type { RecurrenceScope } from '~~/shared/types/api'

defineProps<{ loading?: boolean }>()
const emit = defineEmits<{ confirm: [scope: RecurrenceScope] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const scope = ref<RecurrenceScope>('single')

const items = computed(() =>
  RECURRENCE_SCOPES.map((value) => ({ value, label: t(`events.scope.${value}`) })),
)

watch(open, (value) => {
  if (value) scope.value = 'single'
})
</script>

<template>
  <UModal
    v-model:open="open"
    :ui="BOTTOM_SHEET_UI"
    :title="t('events.scope.deleteTitle')"
    :description="t('events.scope.deleteHint')"
  >
    <template #body>
      <URadioGroup v-model="scope" :items="items" data-testid="scope-delete" />
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center">
        <UButton color="neutral" variant="outline" :disabled="loading" @click="open = false">
          {{ t('common.cancel') }}
        </UButton>
        <UButton
          color="error"
          :loading="loading"
          data-testid="scope-confirm"
          @click="emit('confirm', scope)"
        >
          {{ t('common.delete') }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
