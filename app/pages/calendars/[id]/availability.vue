<script setup lang="ts">
import { addHours, format } from 'date-fns'
import {
  AVAILABILITY_MAX_DAYS,
  AVAILABILITY_NOTE_MAX,
  AVAILABILITY_STATUSES,
} from '~~/shared/constants'
import type {
  ApiResponse,
  AvailabilityBlockDTO,
  CalendarDetailDTO,
  MemberDTO,
} from '~~/shared/types/api'
import {
  QUICK_ACTIONS,
  quickBlock,
  resolveStatus,
  type QuickAction,
} from '~~/shared/utils/availability'

definePageMeta({ middleware: 'auth' })

const FETCH_DAYS = 31
const DAY_MS = 24 * 60 * 60 * 1000
const INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm"

const { t, locale } = useI18n()
const route = useRoute()
const toast = useToast()
const apiError = useApiError()
const { user } = useUserSession()

const id = computed(() => route.params.id as string)
const {
  data: calendarData,
  error,
  refresh: refreshCalendar,
} = await useFetch<ApiResponse<CalendarDetailDTO>>(() => `/api/calendars/${id.value}`)
const { data: membersData } = await useFetch<ApiResponse<MemberDTO[]>>(
  () => `/api/calendars/${id.value}/members`,
)
const calendar = computed(() => calendarData.value?.data)
const members = computed(() => membersData.value?.data ?? [])

// El instante actual se fija en cliente: los estados dependen de la hora del navegador.
const now = ref(new Date())
const {
  data: blocksData,
  error: blocksError,
  refresh: refreshBlocks,
} = await useFetch<ApiResponse<AvailabilityBlockDTO[]>>(
  () => `/api/calendars/${id.value}/availability`,
  {
    server: false,
    query: computed(() => ({
      from: now.value.toISOString(),
      to: new Date(now.value.getTime() + FETCH_DAYS * DAY_MS).toISOString(),
    })),
    watch: false,
  },
)
const blocks = computed(() => blocksData.value?.data ?? [])

async function reload() {
  now.value = new Date()
  await refreshBlocks()
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (now.value = new Date()), 30_000)
})
onBeforeUnmount(() => clearInterval(timer))

const parsed = computed(() =>
  blocks.value.map((block) => ({
    ...block,
    startsAt: new Date(block.startsAt),
    endsAt: new Date(block.endsAt),
  })),
)
const loaded = computed(() => blocksData.value !== undefined)
const statusOf = (userId: string) =>
  resolveStatus(
    parsed.value.filter((block) => block.userId === userId),
    now.value,
  )

const dateTime = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
)
const rangeLabel = (block: { startsAt: Date; endsAt: Date }) =>
  t('availability.range', {
    from: dateTime.value.format(block.startsAt),
    to: dateTime.value.format(block.endsAt),
  })

const mine = computed(() => parsed.value.filter((block) => block.userId === user.value?.id))
const others = computed(() => {
  const names = new Map(members.value.map((m) => [m.userId, m.name]))
  return parsed.value
    .filter((block) => block.userId !== user.value?.id)
    .map((block) => ({ ...block, name: names.get(block.userId) ?? '' }))
})

const saving = ref(false)
async function save(body: {
  status: string
  startsAt: string
  endsAt: string
  note?: string | null
}) {
  saving.value = true
  try {
    await $fetch(`/api/calendars/${id.value}/availability`, { method: 'POST', body })
    toast.add({ title: t('availability.saved'), color: 'success' })
    await reload()
    return true
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
    return false
  } finally {
    saving.value = false
  }
}

function quick(action: QuickAction) {
  const block = quickBlock(action, new Date())
  return save({
    status: block.status,
    startsAt: block.startsAt.toISOString(),
    endsAt: block.endsAt.toISOString(),
  })
}

const statusItems = computed(() =>
  AVAILABILITY_STATUSES.map((value) => ({ value, label: t(`availability.status.${value}`) })),
)
const form = reactive({
  status: 'busy' as (typeof AVAILABILITY_STATUSES)[number],
  startsAt: format(new Date(), INPUT_FORMAT),
  endsAt: format(addHours(new Date(), 1), INPUT_FORMAT),
  note: '',
})
const formError = computed(() => {
  const start = new Date(form.startsAt).getTime()
  const end = new Date(form.endsAt).getTime()
  if (Number.isNaN(start) || Number.isNaN(end)) return t('availability.form.invalid')
  if (end <= start) return t('validation.end_after_start')
  if (end - start > AVAILABILITY_MAX_DAYS * DAY_MS) return t('validation.availability_duration')
  return ''
})

async function submitForm() {
  if (formError.value) return
  const saved = await save({
    status: form.status,
    startsAt: new Date(form.startsAt).toISOString(),
    endsAt: new Date(form.endsAt).toISOString(),
    note: form.note,
  })
  if (saved) form.note = ''
}

const pendingDelete = ref<string | null>(null)
const deleting = ref(false)
const confirmOpen = computed({
  get: () => pendingDelete.value !== null,
  set: (value) => {
    if (!value) pendingDelete.value = null
  },
})

async function removeBlock() {
  if (!pendingDelete.value) return
  deleting.value = true
  try {
    await $fetch(`/api/calendars/${id.value}/availability/${pendingDelete.value}`, {
      method: 'DELETE',
    })
    toast.add({ title: t('availability.deleted'), color: 'success' })
    pendingDelete.value = null
    await reload()
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div>
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refreshCalendar()" />
    <template v-else-if="calendar">
      <CalendarHeader
        :calendar="calendar"
        section
        :title="t('availability.title')"
        :description="t('availability.description', { name: calendar.name })"
      />

      <AppErrorState
        v-if="blocksError"
        class="mb-4"
        :message="t('availability.loadError')"
        @retry="reload()"
      />
      <p v-else-if="!loaded" class="text-sm text-muted" role="status">{{ t('common.loading') }}</p>

      <div v-if="loaded" class="flex flex-col gap-6">
        <section aria-labelledby="availability-members">
          <h2
            id="availability-members"
            class="mb-3 font-heading text-base font-semibold text-highlighted"
          >
            {{ t('availability.members') }}
          </h2>
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="availability-members">
            <li
              v-for="member in members"
              :key="member.userId"
              class="surface-card flex items-center gap-3 p-3 sm:p-4"
              data-testid="availability-member"
              :data-user-id="member.userId"
            >
              <MemberAvatar :name="member.name" :color="member.color" size="lg" />
              <span class="flex min-w-0 flex-col items-start gap-1">
                <span class="max-w-full truncate text-sm font-semibold text-highlighted">
                  {{ member.name
                  }}<span v-if="member.userId === user?.id" class="font-normal text-muted">
                    ({{ t('common.you') }})</span
                  >
                </span>
                <AvailabilityChip :status="statusOf(member.userId)" />
              </span>
            </li>
          </ul>
        </section>

        <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div class="flex min-w-0 flex-col gap-6">
            <section
              class="surface-card flex flex-col gap-3 p-4 sm:p-5"
              :aria-label="t('availability.quick.title')"
            >
              <h2 class="font-heading text-base font-semibold text-highlighted">
                {{ t('availability.quick.title') }}
              </h2>
              <div class="flex flex-wrap gap-2" data-testid="availability-quick">
                <UButton
                  v-for="action in QUICK_ACTIONS"
                  :key="action"
                  color="neutral"
                  variant="outline"
                  size="xl"
                  class="justify-center rounded-full max-sm:min-h-12 max-sm:grow"
                  :label="t(`availability.quick.${action}`)"
                  :disabled="saving"
                  :data-testid="`quick-${action}`"
                  @click="quick(action)"
                />
              </div>
            </section>

            <section
              class="surface-card flex flex-col gap-4 p-4 sm:p-5"
              :aria-label="t('availability.form.title')"
            >
              <h2 class="font-heading text-base font-semibold text-highlighted">
                {{ t('availability.form.title') }}
              </h2>
              <form
                class="grid gap-4 sm:grid-cols-2"
                data-testid="availability-form"
                @submit.prevent="submitForm"
              >
                <UFormField :label="t('availability.form.status')">
                  <USelect
                    v-model="form.status"
                    :items="statusItems"
                    class="w-full"
                    data-testid="availability-status"
                  />
                </UFormField>
                <UFormField
                  :label="t('availability.form.note')"
                  :hint="`${form.note.length}/${AVAILABILITY_NOTE_MAX}`"
                >
                  <UInput
                    v-model="form.note"
                    :maxlength="AVAILABILITY_NOTE_MAX"
                    :placeholder="t('availability.form.notePlaceholder')"
                    class="w-full"
                    data-testid="availability-note"
                  />
                </UFormField>
                <UFormField :label="t('availability.form.start')">
                  <UInput
                    v-model="form.startsAt"
                    type="datetime-local"
                    class="w-full"
                    data-testid="availability-start"
                  />
                </UFormField>
                <UFormField :label="t('availability.form.end')" :error="formError || undefined">
                  <UInput
                    v-model="form.endsAt"
                    type="datetime-local"
                    class="w-full"
                    data-testid="availability-end"
                  />
                </UFormField>
                <div class="sm:col-span-2 sm:justify-self-end">
                  <UButton
                    type="submit"
                    block
                    :label="t('availability.form.submit')"
                    :loading="saving"
                    :disabled="!!formError"
                    data-testid="availability-submit"
                  />
                </div>
              </form>
            </section>
          </div>

          <div class="flex min-w-0 flex-col gap-6">
            <section class="surface-card overflow-hidden" aria-labelledby="availability-mine">
              <h2
                id="availability-mine"
                class="border-b border-default px-4 py-3 sm:px-5 font-heading text-base font-semibold text-highlighted"
              >
                {{ t('availability.mine') }}
              </h2>
              <p
                v-if="mine.length === 0"
                class="px-4 py-6 text-center text-sm text-muted sm:px-5"
                data-testid="availability-mine-empty"
              >
                {{ t('availability.mineEmpty') }}
              </p>
              <ul v-else class="divide-y divide-default" data-testid="availability-mine">
                <li
                  v-for="block in mine"
                  :key="block.id"
                  class="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                  data-testid="availability-mine-item"
                >
                  <div class="flex min-w-0 flex-col items-start gap-1">
                    <AvailabilityChip :status="block.status" />
                    <span class="text-sm text-highlighted tabular-nums">{{
                      rangeLabel(block)
                    }}</span>
                    <p
                      v-if="block.note"
                      class="text-xs break-words text-muted"
                      data-testid="availability-mine-note"
                    >
                      {{ block.note }}
                    </p>
                  </div>
                  <UButton
                    color="error"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    :aria-label="
                      t('availability.deleteAria', {
                        from: dateTime.format(block.startsAt),
                        to: dateTime.format(block.endsAt),
                      })
                    "
                    data-testid="availability-delete"
                    @click="pendingDelete = block.id"
                  />
                </li>
              </ul>
            </section>

            <section class="surface-card overflow-hidden" aria-labelledby="availability-others">
              <h2
                id="availability-others"
                class="border-b border-default px-4 py-3 sm:px-5 font-heading text-base font-semibold text-highlighted"
              >
                {{ t('availability.others') }}
              </h2>
              <p
                v-if="others.length === 0"
                class="px-4 py-6 text-center text-sm text-muted sm:px-5"
                data-testid="availability-others-empty"
              >
                {{ t('availability.othersEmpty') }}
              </p>
              <ul v-else class="divide-y divide-default" data-testid="availability-others">
                <li
                  v-for="block in others"
                  :key="block.id"
                  class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:px-5"
                  data-testid="availability-other-item"
                >
                  <span class="text-sm font-semibold text-highlighted">{{ block.name }}</span>
                  <AvailabilityChip :status="block.status" />
                  <span class="basis-full text-sm text-muted tabular-nums">{{
                    rangeLabel(block)
                  }}</span>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>

      <ConfirmDialog
        v-model:open="confirmOpen"
        :title="t('availability.deleteTitle')"
        :description="t('availability.deleteConfirm')"
        :confirm-label="t('common.delete')"
        :loading="deleting"
        @confirm="removeBlock()"
      />
    </template>
  </div>
</template>
