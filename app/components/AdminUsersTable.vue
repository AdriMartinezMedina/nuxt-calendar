<script setup lang="ts">
import type { AdminUserDTO, ApiResponse, UserRole } from '~~/shared/types/api'

const props = defineProps<{ users: AdminUserDTO[]; query: string }>()
const emit = defineEmits<{ changed: [] }>()

const { t, locale } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { user: me, fetch: refreshSession } = useUserSession()

const filtered = computed(() => {
  const q = props.query.trim().toLowerCase()
  if (!q) return props.users
  return props.users.filter(
    (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
  )
})

function providers(user: AdminUserDTO) {
  return (['password', 'google', 'apple'] as const)
    .filter((key) => user.providers[key])
    .map((key) => t(`admin.users.${key}`))
    .join(' · ')
}

const pending = ref<{ user: AdminUserDTO; role: UserRole } | null>(null)
const saving = ref(false)
const confirmOpen = computed({
  get: () => pending.value !== null,
  set: (value) => {
    if (!value) pending.value = null
  },
})

async function applyRole() {
  if (!pending.value) return
  const { user, role } = pending.value
  saving.value = true
  try {
    await $fetch<ApiResponse<AdminUserDTO>>(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      body: { role },
    })
    toast.add({
      title: t(role === 'admin' ? 'admin.users.promoted' : 'admin.users.demoted', {
        name: user.name,
      }),
      color: 'success',
    })
    pending.value = null
    emit('changed')
    if (user.id === me.value?.id) await refreshSession()
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <AppEmptyState
      v-if="filtered.length === 0"
      icon="i-lucide-user-search"
      :title="t('admin.users.empty')"
    />
    <div
      v-else
      role="region"
      :aria-label="t('admin.tabs.users')"
      tabindex="0"
      class="relative overflow-x-auto rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary border border-default bg-default shadow-xs dark:shadow-none"
    >
      <table class="w-full min-w-190 border-collapse text-sm" data-testid="admin-users-table">
        <thead class="bg-elevated/50 text-xs text-muted">
          <tr>
            <th scope="col" class="px-4 py-2.5 text-left font-medium">
              {{ t('admin.users.user') }}
            </th>
            <th scope="col" class="px-4 py-2.5 text-left font-medium">
              {{ t('admin.users.role') }}
            </th>
            <th scope="col" class="px-4 py-2.5 text-left font-medium">
              {{ t('admin.users.access') }}
            </th>
            <th scope="col" class="px-4 py-2.5 text-right font-medium">
              {{ t('admin.users.calendars') }}
            </th>
            <th scope="col" class="px-4 py-2.5 text-right font-medium">
              {{ t('admin.users.events') }}
            </th>
            <th scope="col" class="px-4 py-2.5 text-left font-medium">
              {{ t('admin.users.joined') }}
            </th>
            <th scope="col" class="px-4 py-2.5 text-right font-medium">
              <span class="sr-only">{{ t('admin.users.actions') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="user in filtered"
            :key="user.id"
            class="border-t border-default hover:bg-elevated/40"
            data-testid="admin-user-row"
          >
            <td class="px-4 py-2.5">
              <div class="flex min-w-0 items-center gap-2.5">
                <MemberAvatar :name="user.name" />
                <div class="min-w-0">
                  <p class="truncate font-semibold text-highlighted">
                    {{ user.name }}
                    <span v-if="user.id === me?.id" class="font-normal text-muted">
                      ({{ t('admin.users.you') }})
                    </span>
                  </p>
                  <p class="truncate text-[13px] text-muted">{{ user.email }}</p>
                </div>
              </div>
            </td>
            <td class="px-4 py-2.5">
              <UBadge
                v-if="user.isAdmin"
                :label="t('admin.users.admin')"
                icon="i-lucide-shield"
                color="neutral"
                variant="solid"
                class="rounded-md"
                data-testid="admin-role-badge"
              />
              <UBadge
                v-else
                :label="t('admin.users.member')"
                color="neutral"
                variant="subtle"
                class="rounded-md"
              />
              <p v-if="user.adminByConfig" class="mt-1 text-xs text-muted">
                {{ t('admin.users.byConfig') }}
              </p>
            </td>
            <td class="px-4 py-2.5 text-muted">{{ providers(user) }}</td>
            <td class="px-4 py-2.5 text-right text-highlighted tabular-nums">
              {{ user.calendarCount }}
            </td>
            <td class="px-4 py-2.5 text-right text-highlighted tabular-nums">
              {{ user.eventCount }}
            </td>
            <td class="px-4 py-2.5 whitespace-nowrap text-muted tabular-nums">
              {{ formatDate(user.createdAt, locale) }}
            </td>
            <td class="px-4 py-2.5 text-right">
              <UButton
                v-if="user.role !== 'admin' && !user.adminByConfig"
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-shield-plus"
                :aria-label="`${t('admin.users.makeAdmin')}: ${user.name}`"
                data-testid="admin-make-admin"
                @click="pending = { user, role: 'admin' }"
              >
                {{ t('admin.users.makeAdmin') }}
              </UButton>
              <UButton
                v-else-if="user.role === 'admin' && !user.adminByConfig && user.id !== me?.id"
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-lucide-shield-minus"
                :aria-label="`${t('admin.users.removeAdmin')}: ${user.name}`"
                data-testid="admin-remove-admin"
                @click="pending = { user, role: 'user' }"
              >
                {{ t('admin.users.removeAdmin') }}
              </UButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="
        pending
          ? `${t(pending.role === 'admin' ? 'admin.users.makeAdmin' : 'admin.users.removeAdmin')}: ${pending.user.name}`
          : ''
      "
      :description="pending?.user.email"
      :confirm-label="
        t(pending?.role === 'admin' ? 'admin.users.makeAdmin' : 'admin.users.removeAdmin')
      "
      :loading="saving"
      @confirm="applyRole"
    />
  </div>
</template>
