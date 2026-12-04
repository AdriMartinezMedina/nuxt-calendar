<script setup lang="ts">
import { addDays, format, setHours, setMinutes, startOfDay } from 'date-fns'
import { POLL_MAX_OPTIONS, POLL_MIN_OPTIONS } from '~~/shared/constants'
import { buildPollSchema } from '~~/shared/schemas/poll'
import type { ApiResponse, PollDTO } from '~~/shared/types/api'

const props = defineProps<{ calendarId: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ created: [poll: PollDTO] }>()
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm"

interface OptionDraft {
  key: number
  start: string
  end: string
}

let nextKey = 0
const draft = (day: number): OptionDraft => {
  const base = addDays(startOfDay(new Date()), day)
  return {
    key: nextKey++,
    start: format(setMinutes(setHours(base, 20), 0), INPUT_FORMAT),
    end: format(setMinutes(setHours(base, 22), 0), INPUT_FORMAT),
  }
}

const title = ref('')
const description = ref('')
const location = ref('')
const closesAt = ref('')
const options = ref<OptionDraft[]>([])
const loading = ref(false)
const error = ref('')
const titleError = ref('')
const optionsError = ref('')
const closeError = ref('')

watch(open, (value) => {
  if (!value) return
  title.value = ''
  description.value = ''
  location.value = ''
  closesAt.value = ''
  options.value = [draft(1), draft(2)]
  error.value = titleError.value = optionsError.value = closeError.value = ''
})

const toIso = (local: string) => {
  const date = new Date(local)
  return Number.isNaN(date.getTime()) ? local : date.toISOString()
}

async function submit() {
  error.value = titleError.value = optionsError.value = closeError.value = ''
  const body = {
    title: title.value,
    description: description.value,
    location: location.value,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    closesAt: closesAt.value ? toIso(closesAt.value) : null,
    options: options.value.map((option) => ({
      startsAt: toIso(option.start),
      endsAt: toIso(option.end),
    })),
  }
  const parsed = buildPollSchema(t).safeParse(body)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === 'title') titleError.value = issue.message
      else if (issue.path[0] === 'closesAt') closeError.value = issue.message
      else optionsError.value = t('polls.form.invalidOptions')
    }
    return
  }
  if (closesAt.value && new Date(closesAt.value).getTime() <= Date.now()) {
    closeError.value = t('polls.form.invalidClose')
    return
  }
  loading.value = true
  try {
    const response = await $fetch<ApiResponse<PollDTO>>(
      `/api/calendars/${props.calendarId}/polls`,
      {
        method: 'POST',
        body: parsed.data,
      },
    )
    toast.add({ title: t('polls.created'), color: 'success' })
    open.value = false
    emit('created', response.data)
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" :title="t('polls.form.title')">
    <template #body>
      <form
        id="poll-form-el"
        class="flex flex-col gap-4"
        data-testid="poll-form"
        novalidate
        @submit.prevent="submit"
      >
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
        <UFormField :label="t('polls.form.name')" :error="titleError || undefined" required>
          <UInput
            v-model="title"
            :placeholder="t('polls.form.namePlaceholder')"
            maxlength="120"
            class="w-full"
            data-testid="poll-title"
          />
        </UFormField>
        <UFormField :label="t('polls.form.description')">
          <UTextarea
            v-model="description"
            maxlength="2000"
            :rows="2"
            class="w-full"
            data-testid="poll-description"
          />
        </UFormField>
        <UFormField :label="t('polls.form.location')">
          <UInput v-model="location" maxlength="200" class="w-full" data-testid="poll-location" />
        </UFormField>

        <fieldset class="flex flex-col gap-3">
          <legend class="text-sm font-medium text-highlighted">
            {{ t('polls.form.options') }}
          </legend>
          <p class="text-xs text-muted">{{ t('polls.form.optionHint') }}</p>
          <div
            v-for="(option, index) in options"
            :key="option.key"
            class="flex flex-col gap-2 rounded-lg border border-default p-3"
            data-testid="poll-option-row"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-medium text-highlighted">{{
                t('polls.form.optionLabel', { n: index + 1 })
              }}</span>
              <UButton
                v-if="options.length > POLL_MIN_OPTIONS"
                color="error"
                variant="ghost"
                icon="i-lucide-trash-2"
                :aria-label="t('polls.form.remove', { n: index + 1 })"
                data-testid="poll-option-remove"
                @click="options.splice(index, 1)"
              />
            </div>
            <div class="grid gap-2 sm:grid-cols-2">
              <UFormField :label="t('polls.form.start', { n: index + 1 })">
                <UInput
                  v-model="option.start"
                  type="datetime-local"
                  class="w-full"
                  data-testid="poll-option-start"
                />
              </UFormField>
              <UFormField :label="t('polls.form.end', { n: index + 1 })">
                <UInput
                  v-model="option.end"
                  type="datetime-local"
                  class="w-full"
                  data-testid="poll-option-end"
                />
              </UFormField>
            </div>
          </div>
          <p v-if="optionsError" class="text-sm text-error" role="alert">{{ optionsError }}</p>
          <UButton
            v-if="options.length < POLL_MAX_OPTIONS"
            color="neutral"
            variant="outline"
            icon="i-lucide-plus"
            :label="t('polls.form.add')"
            class="self-start"
            data-testid="poll-option-add"
            @click="options.push(draft(options.length + 1))"
          />
        </fieldset>

        <UFormField :label="t('polls.form.closesAt')" :error="closeError || undefined">
          <UInput
            v-model="closesAt"
            type="datetime-local"
            class="w-full"
            data-testid="poll-closes"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          class="max-sm:flex-1 max-sm:justify-center"
          :label="t('common.cancel')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="poll-form-el"
          class="max-sm:flex-1 max-sm:justify-center"
          :loading="loading"
          :label="t('polls.form.submit')"
          data-testid="poll-submit"
        />
      </div>
    </template>
  </UModal>
</template>
