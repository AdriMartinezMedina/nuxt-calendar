<script setup lang="ts">
import type { CalendarInput } from '~~/shared/schemas/calendar'
import type { ApiResponse, CalendarDetailDTO } from '~~/shared/types/api'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ created: [calendar: CalendarDetailDTO] }>()
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const loading = ref(false)
const error = ref('')

watch(open, (value) => {
  if (value) error.value = ''
})

async function create(values: CalendarInput) {
  loading.value = true
  error.value = ''
  try {
    const { data } = await $fetch<ApiResponse<CalendarDetailDTO>>('/api/calendars', {
      method: 'POST',
      body: values,
    })
    toast.add({ title: t('calendars.created'), color: 'success' })
    open.value = false
    emit('created', data)
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" :title="t('calendars.new')">
    <template #body>
      <CalendarForm
        :submit-label="t('common.create')"
        :loading="loading"
        :error="error"
        @submit="create"
      />
    </template>
  </UModal>
</template>
