<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { buildCalendarSchema, type CalendarInput } from '~~/shared/schemas/calendar'

const props = defineProps<{
  initial?: { name: string; description: string | null }
  submitLabel: string
  loading?: boolean
  error?: string
}>()
const emit = defineEmits<{ submit: [values: CalendarInput] }>()
const { t } = useI18n()

const schema = computed(() => buildCalendarSchema(t))
const state = reactive({
  name: props.initial?.name ?? '',
  description: props.initial?.description ?? '',
})

function onSubmit({ data }: FormSubmitEvent<CalendarInput>) {
  emit('submit', data)
}
</script>

<template>
  <UForm :schema="schema" :state="state" class="flex flex-col gap-4" @submit="onSubmit">
    <UAlert v-if="error" color="error" variant="subtle" :title="error" role="alert" />
    <UFormField name="name" :label="t('calendars.form.name')" required>
      <UInput
        v-model="state.name"
        :placeholder="t('calendars.form.namePlaceholder')"
        class="w-full"
      />
    </UFormField>
    <UFormField name="description" :label="t('calendars.form.description')">
      <UTextarea v-model="state.description" :rows="3" class="w-full" />
    </UFormField>
    <div class="flex justify-end">
      <UButton type="submit" :loading="loading">{{ submitLabel }}</UButton>
    </div>
  </UForm>
</template>
