<script setup lang="ts">
import { MAX_SHIFT_BATCH } from '~~/shared/constants'
import type { ApiResponse, MemberDTO, ShiftTemplateDTO } from '~~/shared/types/api'
import { daysBetween, expandPattern, isIsoDate, parsePattern } from '~~/shared/utils/shifts'

const props = defineProps<{
  calendarId: string
  templates: ShiftTemplateDTO[]
  members: MemberDTO[]
  defaultMember: string
  from: string
  to: string
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ applied: [] }>()
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const text = ref('')
const member = ref('')
const fromDate = ref('')
const toDate = ref('')
const loading = ref(false)
const error = ref('')

watch(open, (value) => {
  if (!value) return
  text.value = ''
  error.value = ''
  member.value = props.defaultMember
  fromDate.value = props.from
  toDate.value = props.to
})

const memberItems = computed(() => props.members.map((m) => ({ value: m.userId, label: m.name })))
const parsed = computed(() =>
  parsePattern(
    text.value,
    props.templates.map((tpl) => tpl.code),
  ),
)
const days = computed(() =>
  isIsoDate(fromDate.value) && isIsoDate(toDate.value)
    ? daysBetween(fromDate.value, toDate.value) + 1
    : 0,
)
const tooLong = computed(() => days.value > MAX_SHIFT_BATCH)
const unknownMessage = computed(() =>
  parsed.value.unknown.length
    ? t('shifts.patternForm.unknown', { codes: parsed.value.unknown.join(', ') })
    : '',
)
const canApply = computed(
  () =>
    parsed.value.steps.length > 0 &&
    !parsed.value.unknown.length &&
    days.value > 0 &&
    !tooLong.value,
)

async function apply() {
  if (!canApply.value) return
  const idByCode = new Map(props.templates.map((tpl) => [tpl.code, tpl.id]))
  const assignments = expandPattern(parsed.value.steps, fromDate.value, toDate.value).map(
    (entry) => ({
      date: entry.date,
      templateId: idByCode.get(entry.code)!,
    }),
  )
  loading.value = true
  error.value = ''
  try {
    await $fetch<ApiResponse<unknown>>(`/api/calendars/${props.calendarId}/shifts`, {
      method: 'PUT',
      body: { userId: member.value, assignments },
    })
    toast.add({ title: t('shifts.patternForm.applied'), color: 'success' })
    open.value = false
    emit('applied')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" :title="t('shifts.patternForm.title')">
    <template #body>
      <form
        id="shift-pattern-form-el"
        class="flex flex-col gap-4"
        data-testid="shift-pattern-form"
        @submit.prevent="apply"
      >
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
        <UFormField :label="t('shifts.member')">
          <USelect
            v-model="member"
            :items="memberItems"
            class="w-full"
            data-testid="pattern-member"
          />
        </UFormField>
        <UFormField
          :label="t('shifts.patternForm.label')"
          :hint="t('shifts.patternForm.hint')"
          :error="unknownMessage || undefined"
        >
          <UInput
            v-model="text"
            class="w-full"
            placeholder="2M-2T-2N-4L"
            data-testid="pattern-text"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('shifts.patternForm.from')">
            <UInput v-model="fromDate" type="date" class="w-full" data-testid="pattern-from" />
          </UFormField>
          <UFormField :label="t('shifts.patternForm.to')">
            <UInput v-model="toDate" type="date" class="w-full" data-testid="pattern-to" />
          </UFormField>
        </div>
        <p v-if="tooLong" class="text-sm text-error">
          {{ t('shifts.patternForm.tooLong', { max: MAX_SHIFT_BATCH }) }}
        </p>
        <p v-else-if="canApply" class="text-sm text-muted" data-testid="pattern-preview">
          {{ t('shifts.patternForm.preview', { count: days }) }}
        </p>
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
          form="shift-pattern-form-el"
          class="max-sm:flex-1 max-sm:justify-center"
          :disabled="!canApply"
          :loading="loading"
          :label="t('shifts.patternForm.apply')"
          data-testid="pattern-apply"
        />
      </div>
    </template>
  </UModal>
</template>
