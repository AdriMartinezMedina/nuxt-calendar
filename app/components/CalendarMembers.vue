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
      <h2 class="font-heading text-base font-semibold text-highlighted">{{ t('calendar.members.title') }}</h2>
    </template>

    <ul class="divide-y divide-default">
      <li
        v-for="member in members"
        :key="member.userId"
        class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        data-testid="member-row"
      >
        <div class="flex min-w-0 items-center gap-3">
          <MemberAvatar :name="member.name" :color="member.color" size="lg" />
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-highlighted">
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
          <RoleBadge v-else :role="member.role" />

          <UPopover v-if="member.userId === currentUserId">
            <UButton
              color="neutral"
              variant="outline"
              :aria-label="t('calendar.members.color')"
            >
              <span
                class="size-4 rounded-full ring-1 ring-black/10"
                :style="{ backgroundColor: member.color }"
                aria-hidden="true"
              />
              <UIcon name="i-lucide-chevron-down" class="size-4 text-muted" aria-hidden="true" />
            </UButton>
            <template #content>
              <div class="grid grid-cols-4 gap-2 p-3">
                <button
                  v-for="color in MEMBER_COLORS"
                  :key="color"
                  type="button"
                  class="size-8 rounded-full ring-offset-2 ring-offset-(--ui-bg) focus-visible:outline-2 focus-visible:outline-primary"
                  :class="member.color === color ? 'ring-2 ring-inverted' : ''"
                  :style="{ backgroundColor: color }"
                  :aria-label="color"
                  :aria-pressed="member.color === color"
                  @click="update(member, { color })"
                />
              </div>
            </template>
          </UPopover>

          <UButton
            v-if="member.userId === currentUserId || isOwner"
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
