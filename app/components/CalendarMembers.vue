<script setup lang="ts">
import { MEMBER_COLORS } from '~~/shared/constants'
import type { CalendarRole, MemberDTO } from '~~/shared/types/api'

const props = defineProps<{
  calendarId: string
  members: MemberDTO[]
  role: CalendarRole
  currentUserId: string
}>()
const emit = defineEmits<{ changed: []; left: [] }>()
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const roleItems = computed(() => [
  { label: t('roles.owner'), value: 'owner' },
  { label: t('roles.editor'), value: 'editor' },
  { label: t('roles.viewer'), value: 'viewer' },
])

const isOwner = computed(() => props.role === 'owner')
const pendingRemoval = ref<MemberDTO | null>(null)
const removing = ref(false)
const confirmOpen = computed({
  get: () => pendingRemoval.value !== null,
  set: (value) => {
    if (!value) pendingRemoval.value = null
  },
})

const url = (member: MemberDTO) => `/api/calendars/${props.calendarId}/members/${member.userId}`

async function update(member: MemberDTO, body: { role?: string; color?: string }) {
  try {
    await $fetch(url(member), { method: 'PATCH', body })
    toast.add({ title: t('calendar.members.updated'), color: 'success' })
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    emit('changed')
  }
}

async function confirmRemoval() {
  const member = pendingRemoval.value
  if (!member) return
  removing.value = true
  try {
    await $fetch(url(member), { method: 'DELETE' })
    pendingRemoval.value = null
    if (member.userId === props.currentUserId) emit('left')
    else emit('changed')
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <UCard>
    <template #header>
      <h2 class="font-medium text-highlighted">{{ t('calendar.members.title') }}</h2>
    </template>

    <ul class="divide-y divide-default">
      <li
        v-for="member in members"
        :key="member.userId"
        class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        data-testid="member-row"
      >
        <div class="flex min-w-0 items-center gap-3">
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-medium text-white"
            :style="{ backgroundColor: member.color }"
            aria-hidden="true"
          >
            {{ initialOf(member.name) }}
          </span>
          <div class="min-w-0">
            <p class="truncate font-medium text-highlighted">
              {{ member.name }}
              <span v-if="member.userId === currentUserId" class="text-muted">
                ({{ t('common.you') }})
              </span>
            </p>
            <p class="truncate text-sm text-muted">{{ member.email }}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <USelect
            v-if="isOwner"
            :model-value="member.role"
            :items="roleItems"
            :aria-label="`${t('common.role')}: ${member.name}`"
            class="w-40"
            @update:model-value="update(member, { role: $event as string })"
          />
          <UBadge v-else :label="t(`roles.${member.role}`)" color="neutral" variant="subtle" />

          <UPopover v-if="member.userId === currentUserId">
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-palette"
              :aria-label="t('calendar.members.color')"
            />
            <template #content>
              <div class="grid grid-cols-4 gap-2 p-3">
                <button
                  v-for="color in MEMBER_COLORS"
                  :key="color"
                  type="button"
                  class="size-8 rounded-full border-2 focus-visible:outline-2 focus-visible:outline-primary"
                  :class="member.color === color ? 'border-highlighted' : 'border-transparent'"
                  :style="{ backgroundColor: color }"
                  :aria-label="color"
                  @click="update(member, { color })"
                />
              </div>
            </template>
          </UPopover>

          <UButton
            v-if="member.userId === currentUserId || isOwner"
            size="sm"
            color="error"
            variant="ghost"
            :icon="member.userId === currentUserId ? 'i-lucide-log-out' : 'i-lucide-user-minus'"
            @click="pendingRemoval = member"
          >
            {{ member.userId === currentUserId ? t('common.leave') : t('common.remove') }}
          </UButton>
        </div>
      </li>
    </ul>

    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="
        pendingRemoval?.userId === currentUserId
          ? t('calendar.members.leaveConfirm')
          : t('calendar.members.removeConfirm')
      "
      :confirm-label="
        pendingRemoval?.userId === currentUserId ? t('common.leave') : t('common.remove')
      "
      :loading="removing"
      @confirm="confirmRemoval"
    />
  </UCard>
</template>
