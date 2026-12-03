<script setup lang="ts">
import { DEFAULT_SHIFT_TEMPLATES, MEMBER_COLORS } from '~~/shared/constants'
import { buildShiftTemplateSchema } from '~~/shared/schemas/shift'
import type { ApiResponse, ShiftTemplateDTO } from '~~/shared/types/api'

const props = defineProps<{ calendarId: string; templates: ShiftTemplateDTO[]; canEdit: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const schema = computed(() => buildShiftTemplateSchema(t))
const base = () => `/api/calendars/${props.calendarId}/shift-templates`

interface FormState {
  name: string
  code: string
  color: string
  fullDay: boolean
  blocksTime: boolean
  startTime: string
  endTime: string
}

const blank = (): FormState => ({
  name: '',
  code: '',
  color: MEMBER_COLORS[0],
  fullDay: false,
  blocksTime: true,
  startTime: '09:00',
  endTime: '17:00',
})

const form = ref(false)
const editingId = ref<string | null>(null)
const state = reactive<FormState>(blank())
const error = ref('')
const loading = ref(false)
const deleting = ref<ShiftTemplateDTO | null>(null)
const confirmDelete = ref(false)

const payload = computed(() => ({
  name: state.name,
  code: state.code,
  color: state.color,
  startTime: state.fullDay ? null : state.startTime,
  endTime: state.fullDay ? null : state.endTime,
  blocksTime: state.fullDay ? state.blocksTime : true,
}))

function startCreate() {
  editingId.value = null
  Object.assign(state, blank())
  error.value = ''
  form.value = true
}

function startEdit(template: ShiftTemplateDTO) {
  editingId.value = template.id
  Object.assign(state, {
    name: template.name,
    code: template.code,
    color: template.color,
    fullDay: !template.startTime,
    blocksTime: template.blocksTime,
    startTime: template.startTime ?? '09:00',
    endTime: template.endTime ?? '17:00',
  })
  error.value = ''
  form.value = true
}

watch(open, (value) => {
  if (!value) form.value = false
})

async function submit() {
  loading.value = true
  error.value = ''
  const editing = editingId.value
  try {
    await $fetch<ApiResponse<ShiftTemplateDTO>>(editing ? `${base()}/${editing}` : base(), {
      method: editing ? 'PATCH' : 'POST',
      body: payload.value,
    })
    toast.add({
      title: t(editing ? 'shifts.template.updated' : 'shifts.template.created'),
      color: 'success',
    })
    form.value = false
    emit('changed')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
}

async function createDefaults() {
  loading.value = true
  const taken = new Set(props.templates.map((tpl) => tpl.code.toLowerCase()))
  try {
    for (const tpl of DEFAULT_SHIFT_TEMPLATES) {
      if (taken.has(tpl.code.toLowerCase())) continue
      await $fetch(base(), {
        method: 'POST',
        body: {
          name: t(`shifts.defaults.${tpl.key}`),
          code: tpl.code,
          color: tpl.color,
          startTime: tpl.startTime,
          endTime: tpl.endTime,
          blocksTime: tpl.blocksTime,
        },
      })
    }
    toast.add({ title: t('shifts.template.created'), color: 'success' })
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    loading.value = false
    emit('changed')
  }
}

function askDelete(template: ShiftTemplateDTO) {
  deleting.value = template
  confirmDelete.value = true
}

async function remove() {
  if (!deleting.value) return
  loading.value = true
  try {
    await $fetch(`${base()}/${deleting.value.id}`, { method: 'DELETE' })
    toast.add({ title: t('shifts.template.deleted'), color: 'success' })
    confirmDelete.value = false
    emit('changed')
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    loading.value = false
  }
}

const hours = (template: ShiftTemplateDTO) =>
  template.startTime && template.endTime
    ? `${template.startTime}–${template.endTime}${template.crossesMidnight ? ' (+1)' : ''}`
    : template.blocksTime
      ? t('shifts.fullDay')
      : t('shifts.fullDayFree')
</script>

<template>
  <div>
    <UModal v-model:open="open" :title="t('shifts.template.list')">
      <template #body>
        <div class="flex flex-col gap-4" data-testid="shift-templates">
          <template v-if="!form">
            <p v-if="templates.length === 0" class="text-sm text-muted">
              {{ canEdit ? t('shifts.empty') : t('shifts.emptyViewer') }}
            </p>
            <ul v-else class="flex flex-col gap-2">
              <li
                v-for="template in templates"
                :key="template.id"
                class="flex items-center gap-3 rounded-lg border border-default p-2"
                data-testid="shift-template"
              >
                <span
                  class="flex size-9 shrink-0 items-center justify-center rounded border text-sm font-semibold"
                  :style="{ backgroundColor: `${template.color}33`, borderColor: template.color }"
                >
                  {{ template.code }}
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-highlighted">{{ template.name }}</p>
                  <p class="text-xs text-muted">{{ hours(template) }}</p>
                </div>
                <template v-if="canEdit">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-pencil"
                    :aria-label="t('common.edit')"
                    data-testid="shift-template-edit"
                    @click="startEdit(template)"
                  />
                  <UButton
                    color="error"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    :aria-label="t('common.delete')"
                    data-testid="shift-template-delete"
                    @click="askDelete(template)"
                  />
                </template>
              </li>
            </ul>
            <div v-if="canEdit" class="flex flex-wrap justify-end gap-2">
              <UButton
                v-if="templates.length === 0"
                color="neutral"
                variant="outline"
                :loading="loading"
                :label="t('shifts.template.createDefaults')"
                data-testid="shift-defaults"
                @click="createDefaults"
              />
              <UButton
                icon="i-lucide-plus"
                :label="t('shifts.template.new')"
                data-testid="shift-template-new"
                @click="startCreate"
              />
            </div>
          </template>

          <UForm
            v-else
            :schema="schema"
            :state="payload"
            class="flex flex-col gap-4"
            data-testid="shift-template-form"
            @submit="submit"
          >
            <p class="text-sm font-medium text-highlighted">
              {{ editingId ? t('shifts.template.edit') : t('shifts.template.new') }}
            </p>
            <UAlert v-if="error" color="error" variant="subtle" :title="error" />
            <div class="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <UFormField name="name" :label="t('shifts.template.name')" required>
                <UInput v-model="state.name" class="w-full" maxlength="30" />
              </UFormField>
              <UFormField name="code" :label="t('shifts.template.code')" required>
                <UInput v-model="state.code" class="w-full" maxlength="3" />
              </UFormField>
            </div>
            <USwitch v-model="state.fullDay" :label="t('shifts.template.fullDay')" />
            <USwitch
              v-if="state.fullDay"
              v-model="state.blocksTime"
              :label="t('shifts.template.blocksTime')"
              :description="t('shifts.template.blocksTimeHint')"
              data-testid="shift-template-blocks-time"
            />
            <div v-if="!state.fullDay" class="grid gap-4 sm:grid-cols-2">
              <UFormField name="startTime" :label="t('shifts.template.start')" required>
                <UInput v-model="state.startTime" type="time" class="w-full" />
              </UFormField>
              <UFormField name="endTime" :label="t('shifts.template.end')" required>
                <UInput v-model="state.endTime" type="time" class="w-full" />
              </UFormField>
            </div>
            <p
              v-if="!state.fullDay && state.endTime && state.endTime <= state.startTime"
              class="text-xs text-muted"
            >
              {{ t('shifts.template.crossesMidnight') }}
            </p>
            <fieldset>
              <legend class="mb-1.5 text-sm font-medium text-highlighted">
                {{ t('shifts.template.color') }}
              </legend>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="color in MEMBER_COLORS"
                  :key="color"
                  type="button"
                  class="size-7 rounded-full border-2"
                  :class="state.color === color ? 'border-highlighted' : 'border-transparent'"
                  :style="{ backgroundColor: color }"
                  :aria-label="color"
                  :aria-pressed="state.color === color"
                  @click="state.color = color"
                />
              </div>
            </fieldset>
            <div class="flex justify-end gap-2">
              <UButton
                color="neutral"
                variant="ghost"
                :label="t('common.cancel')"
                @click="form = false"
              />
              <UButton
                type="submit"
                :loading="loading"
                :label="t('common.save')"
                data-testid="shift-template-save"
              />
            </div>
          </UForm>
        </div>
      </template>
    </UModal>
    <ConfirmDialog
      v-model:open="confirmDelete"
      :title="t('common.delete')"
      :description="t('shifts.template.deleteConfirm')"
      :confirm-label="t('common.delete')"
      :loading="loading"
      @confirm="remove"
    />
  </div>
</template>
