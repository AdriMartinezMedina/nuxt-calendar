<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import {
  ACCENT_COLORS,
  ACCENT_SWATCHES,
  EVENT_CATEGORIES,
  EVENT_COLOR_MODES,
  SURFACE_TINT_HUES,
  SURFACE_TONES,
  WEEK_STARTS,
} from '~~/shared/constants'
import {
  buildPasswordSchema,
  buildProfileSchema,
  type PasswordInput,
} from '~~/shared/schemas/account'
import type {
  AccountDTO,
  ApiResponse,
  EventCategory,
  SurfaceTone,
  UserPreferences,
} from '~~/shared/types/api'
import { VIEW_MODES } from '~~/shared/utils/calendar-view'
import { categoryColor, surfaceTint } from '~~/shared/utils/preferences'

definePageMeta({ middleware: 'auth' })

const { t, locale, locales, setLocale } = useI18n()
useHead({ title: () => t('account.title') })
const toast = useToast()
const apiError = useApiError()
const colorMode = useColorMode()
const { preferences, save: savePreferences } = usePreferences()
const { fetch: refreshSession, clear: clearSession } = useUserSession()

const { data, error, refresh } = await useFetch<ApiResponse<AccountDTO>>('/api/me')
const account = computed(() => data.value?.data)

// --- Preferencias: se guardan al momento, sin botón -------------------------------------------
async function setPreference(patch: Partial<UserPreferences>) {
  try {
    await savePreferences(patch)
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  }
}

function setCategoryColor(category: EventCategory, color: string | null) {
  const next = Object.fromEntries(
    Object.entries(preferences.value.categoryColors).filter(([key]) => key !== category),
  )
  setPreference({ categoryColors: color ? { ...next, [category]: color } : next })
}

const modeItems = computed(() => [
  { value: 'light', label: t('account.appearance.light'), icon: 'i-lucide-sun' },
  { value: 'dark', label: t('account.appearance.dark'), icon: 'i-lucide-moon' },
  { value: 'system', label: t('account.appearance.system'), icon: 'i-lucide-monitor' },
])
const GRAY_PREVIEW = {
  warm: ['#f5f5f4', '#a8a29e', '#292524'],
  cool: ['#f1f5f9', '#94a3b8', '#1e293b'],
  neutral: ['#f4f4f5', '#a1a1aa', '#27272a'],
} as const
const DEFAULT_CUSTOM_SURFACE = '#f472b6'
const PRESET_SURFACES = SURFACE_TONES.filter((surface) => surface !== 'custom')
/** Tres tonos (fondo, gris medio, oscuro) con los que se ve cada fondo en su botón. */
function surfacePreview(surface: SurfaceTone): string[] {
  if (surface in GRAY_PREVIEW) return [...GRAY_PREVIEW[surface as keyof typeof GRAY_PREVIEW]]
  const { hue, strength } =
    surface === 'custom'
      ? surfaceTint(preferences.value.surfaceColor ?? DEFAULT_CUSTOM_SURFACE)
      : { hue: SURFACE_TINT_HUES[surface as keyof typeof SURFACE_TINT_HUES], strength: 1 }
  return [
    `oklch(97% ${0.022 * strength} ${hue})`,
    `oklch(70.9% ${0.03 * strength} ${hue})`,
    `oklch(26.8% ${0.02 * strength} ${hue})`,
  ]
}
function setCustomSurface(color: string) {
  setPreference({ surface: 'custom', surfaceColor: color.toLowerCase() })
}
const COLOR_MODE_ICONS = {
  event: 'i-lucide-paintbrush',
  member: 'i-lucide-users',
  category: 'i-lucide-tag',
} as const
const viewItems = computed(() => VIEW_MODES.map((mode) => ({ value: mode, label: t(`views.${mode}`) })))
const localeItems = computed(() =>
  (locales.value as { code: 'es' | 'en'; name: string }[]).map((item) => ({
    value: item.code,
    label: item.name,
  })),
)

// --- Perfil -----------------------------------------------------------------------------------
const timezones = (() => {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return ['Europe/Madrid', 'Atlantic/Canary', 'UTC']
  }
})()
const profileSchema = computed(() => buildProfileSchema(t).pick({ name: true, timezone: true }))
const profile = reactive({ name: '', timezone: 'Europe/Madrid' })
watch(
  account,
  (value) => {
    if (value) Object.assign(profile, { name: value.name, timezone: value.timezone })
  },
  { immediate: true },
)
const savingProfile = ref(false)
async function saveProfile() {
  savingProfile.value = true
  try {
    await $fetch('/api/me', { method: 'PATCH', body: { ...profile } })
    await Promise.all([refresh(), refreshSession()])
    toast.add({ title: t('account.profile.saved'), color: 'success' })
  } catch (e) {
    toast.add({ title: apiError(e), color: 'error' })
  } finally {
    savingProfile.value = false
  }
}

// --- Contraseña -------------------------------------------------------------------------------
const passwordSchema = computed(() => buildPasswordSchema(t))
const password = reactive({ currentPassword: '', newPassword: '' })
const savingPassword = ref(false)
const passwordError = ref('')
async function savePassword({ data: values }: FormSubmitEvent<PasswordInput>) {
  savingPassword.value = true
  passwordError.value = ''
  try {
    await $fetch('/api/me/password', {
      method: 'PUT',
      body: account.value?.hasPassword ? values : { newPassword: values.newPassword },
    })
    Object.assign(password, { currentPassword: '', newPassword: '' })
    await refresh()
    toast.add({ title: t('account.security.passwordSaved'), color: 'success' })
  } catch (e) {
    passwordError.value = apiError(e)
  } finally {
    savingPassword.value = false
  }
}

// --- Borrar cuenta ----------------------------------------------------------------------------
interface DeletionPlan {
  deleted: { id: string; name: string }[]
  transferred: { id: string; name: string; to: { id: string; name: string } }[]
}
const deleteOpen = ref(false)
const deleteConfirm = ref('')
const deleting = ref(false)
const deleteError = ref('')
const plan = ref<DeletionPlan | null>(null)
async function openDelete() {
  deleteConfirm.value = ''
  deleteError.value = ''
  plan.value = null
  deleteOpen.value = true
  try {
    plan.value = (await $fetch<ApiResponse<DeletionPlan>>('/api/me/deletion-plan')).data
  } catch (e) {
    deleteError.value = apiError(e)
  }
}
const canDelete = computed(
  () => deleteConfirm.value.trim().toLowerCase() === account.value?.email.toLowerCase(),
)
async function deleteAccount() {
  deleting.value = true
  deleteError.value = ''
  try {
    await $fetch('/api/me', { method: 'DELETE', body: { confirm: deleteConfirm.value } })
    if ('caches' in window) {
      await Promise.all((await caches.keys()).map((key) => caches.delete(key)))
    }
    await clearSession()
    await navigateTo('/')
  } catch (e) {
    deleteError.value = apiError(e)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div>
    <AppPageHeader
      :title="t('account.title')"
      :description="t('account.description')"
      back-to="/calendars"
      :back-label="t('nav.calendars')"
    />
    <AppErrorState v-if="error" :message="apiError(error)" @retry="refresh()" />
    <div
      v-else-if="account"
      class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div class="flex min-w-0 flex-col gap-6">
        <!-- Apariencia -->
        <UCard data-testid="appearance-card">
          <template #header>
            <h2 class="font-heading text-base font-semibold text-highlighted">
              {{ t('account.appearance.title') }}
            </h2>
            <p class="mt-0.5 text-sm text-muted">{{ t('account.appearance.description') }}</p>
          </template>
          <div class="flex flex-col gap-6">
            <fieldset>
              <legend class="mb-2 text-sm font-medium text-highlighted">
                {{ t('account.appearance.mode') }}
              </legend>
              <div
                class="inline-flex w-full rounded-lg border border-default bg-elevated p-0.5 sm:w-auto"
              >
                <button
                  v-for="item in modeItems"
                  :key="item.value"
                  type="button"
                  class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary lg:h-9"
                  :class="
                    colorMode.preference === item.value
                      ? 'bg-default font-semibold text-highlighted shadow-xs dark:ring dark:ring-accented'
                      : 'text-muted hover:text-highlighted'
                  "
                  :aria-pressed="colorMode.preference === item.value"
                  :data-testid="`mode-${item.value}`"
                  @click="colorMode.preference = item.value"
                >
                  <UIcon :name="item.icon" class="size-4" />
                  {{ item.label }}
                </button>
              </div>
            </fieldset>

            <fieldset>
              <legend class="mb-2 text-sm font-medium text-highlighted">
                {{ t('account.appearance.accent') }}
              </legend>
              <div class="grid grid-cols-5 gap-2 sm:grid-cols-9">
                <button
                  v-for="accent in ACCENT_COLORS"
                  :key="accent"
                  type="button"
                  class="group flex flex-col items-center gap-1.5 rounded-lg p-1.5 text-xs text-muted focus-visible:outline-2 focus-visible:outline-primary"
                  :aria-pressed="preferences.accent === accent"
                  :data-testid="`accent-${accent}`"
                  @click="setPreference({ accent })"
                >
                  <span
                    class="flex size-10 items-center justify-center rounded-full ring-offset-2 ring-offset-(--ui-bg) transition-transform group-hover:scale-105"
                    :class="[
                      preferences.accent === accent ? 'ring-2 ring-inverted' : '',
                      // «Tinta» es el negro en claro y el blanco en oscuro: se pinta como inverso.
                      accent === 'ink' ? 'bg-inverted' : '',
                      accent === 'ink' && preferences.accent !== accent ? 'ring-1 ring-accented' : '',
                    ]"
                    :style="accent === 'ink' ? undefined : { backgroundColor: ACCENT_SWATCHES[accent] }"
                  >
                    <UIcon
                      v-if="preferences.accent === accent"
                      name="i-lucide-check"
                      class="size-5"
                      :class="accent === 'ink' ? 'text-inverted' : 'text-white'"
                    />
                  </span>
                  <span
                    :class="preferences.accent === accent ? 'font-semibold text-highlighted' : ''"
                    >{{ t(`account.accents.${accent}`) }}</span
                  >
                </button>
              </div>
            </fieldset>

            <fieldset>
              <legend class="mb-2 text-sm font-medium text-highlighted">
                {{ t('account.appearance.surface') }}
              </legend>
              <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
                <button
                  v-for="surface in PRESET_SURFACES"
                  :key="surface"
                  type="button"
                  class="flex flex-col min-w-0 gap-2 rounded-lg border p-2.5 text-left text-xs sm:p-3 sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                  :class="
                    preferences.surface === surface
                      ? 'border-inverted bg-elevated font-semibold text-highlighted'
                      : 'border-default text-muted hover:border-accented'
                  "
                  :aria-pressed="preferences.surface === surface"
                  :data-testid="`surface-${surface}`"
                  @click="setPreference({ surface })"
                >
                  <span class="flex -space-x-1.5" aria-hidden="true">
                    <span
                      v-for="swatch in surfacePreview(surface)"
                      :key="swatch"
                      class="size-5 rounded-full ring-2 ring-(--ui-bg)"
                      :style="{ backgroundColor: swatch }"
                    />
                  </span>
                  {{ t(`account.surfaces.${surface}`) }}
                </button>
                <label
                  class="relative flex cursor-pointer flex-col min-w-0 gap-2 rounded-lg border p-2.5 text-left text-xs sm:p-3 sm:text-sm transition-colors focus-within:outline-2 focus-within:outline-primary"
                  :class="
                    preferences.surface === 'custom'
                      ? 'border-inverted bg-elevated font-semibold text-highlighted'
                      : 'border-dashed border-accented text-muted hover:border-inverted'
                  "
                  data-testid="surface-custom"
                >
                  <span class="flex -space-x-1.5" aria-hidden="true">
                    <span
                      v-for="swatch in surfacePreview('custom')"
                      :key="swatch"
                      class="size-5 rounded-full ring-2 ring-(--ui-bg)"
                      :style="{ backgroundColor: swatch }"
                    />
                  </span>
                  <span class="flex items-center gap-1">
                    <UIcon name="i-lucide-pipette" class="size-3.5 shrink-0" aria-hidden="true" />
                    {{ t('account.surfaces.custom') }}
                  </span>
                  <input
                    type="color"
                    class="absolute inset-0 size-full cursor-pointer opacity-0"
                    :value="preferences.surfaceColor ?? DEFAULT_CUSTOM_SURFACE"
                    :aria-label="t('account.appearance.customSurface')"
                    data-testid="surface-custom-input"
                    @change="setCustomSurface(($event.target as HTMLInputElement).value)"
                  >
                </label>
              </div>
              <p class="mt-2 text-xs text-muted">{{ t('account.appearance.surfaceHint') }}</p>
            </fieldset>

            <div
              class="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-accented bg-canvas p-3"
              aria-hidden="true"
            >
              <span class="text-xs font-medium tracking-wide text-muted uppercase">{{
                t('account.appearance.preview')
              }}</span>
              <UButton size="sm" icon="i-lucide-plus" tabindex="-1">{{ t('events.new') }}</UButton>
              <UBadge variant="outline">{{ t('common.today') }}</UBadge>
              <span class="text-sm font-semibold text-primary">{{ t('nav.calendars') }}</span>
            </div>
          </div>
        </UCard>

        <!-- Calendario -->
        <UCard data-testid="calendar-prefs-card">
          <template #header>
            <h2 class="font-heading text-base font-semibold text-highlighted">
              {{ t('account.calendar.title') }}
            </h2>
            <p class="mt-0.5 text-sm text-muted">{{ t('account.calendar.description') }}</p>
          </template>
          <div class="flex flex-col gap-6">
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField :label="t('account.calendar.weekStart')">
                <USelect
                  :model-value="preferences.weekStart"
                  :items="WEEK_STARTS.map((value) => ({ value, label: t(`account.weekStarts.${value}`) }))"
                  class="w-full"
                  data-testid="week-start"
                  @update:model-value="setPreference({ weekStart: $event as 0 | 1 })"
                />
              </UFormField>
              <UFormField :label="t('account.calendar.defaultView')">
                <USelect
                  :model-value="preferences.defaultView"
                  :items="viewItems"
                  class="w-full"
                  data-testid="default-view"
                  @update:model-value="
                    setPreference({ defaultView: $event as UserPreferences['defaultView'] })
                  "
                />
              </UFormField>
            </div>

            <fieldset>
              <legend class="mb-2 text-sm font-medium text-highlighted">
                {{ t('colors.colorBy') }}
              </legend>
              <div class="grid gap-2 sm:grid-cols-3">
                <button
                  v-for="mode in EVENT_COLOR_MODES"
                  :key="mode"
                  type="button"
                  class="flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                  :class="
                    preferences.eventColorMode === mode
                      ? 'border-inverted bg-elevated'
                      : 'border-default hover:border-accented'
                  "
                  :aria-pressed="preferences.eventColorMode === mode"
                  :data-testid="`color-mode-${mode}`"
                  @click="setPreference({ eventColorMode: mode })"
                >
                  <span class="flex items-center gap-2 text-sm font-semibold text-highlighted">
                    <UIcon :name="COLOR_MODE_ICONS[mode]" class="size-4" />
                    {{ t(`colors.modes.${mode}`) }}
                  </span>
                  <span class="text-xs text-muted">{{ t(`colors.hints.${mode}`) }}</span>
                </button>
              </div>
            </fieldset>

            <fieldset>
              <legend class="mb-1 text-sm font-medium text-highlighted">
                {{ t('account.calendar.categoryColors') }}
              </legend>
              <p class="mb-3 text-xs text-muted">{{ t('account.calendar.categoryColorsHint') }}</p>
              <ul class="grid gap-2 sm:grid-cols-2">
                <li
                  v-for="category in EVENT_CATEGORIES"
                  :key="category"
                  class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-1.5"
                >
                  <span class="flex items-center gap-2 text-sm text-highlighted">
                    <span
                      class="size-3 rounded-full"
                      :style="{
                        backgroundColor: categoryColor(category, preferences.categoryColors),
                      }"
                      aria-hidden="true"
                    />
                    {{ t(`events.categories.${category}`) }}
                  </span>
                  <UPopover :content="{ align: 'end' }">
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      icon="i-lucide-palette"
                      :aria-label="
                        t('account.calendar.changeCategoryColor', {
                          category: t(`events.categories.${category}`),
                        })
                      "
                      :data-testid="`category-color-${category}`"
                    />
                    <template #content>
                      <div class="w-64 p-3">
                        <ColorSwatchPicker
                          :model-value="preferences.categoryColors[category] ?? null"
                          :name="`category-${category}`"
                          :default-label="t('events.colorDefault')"
                          :default-color="categoryColor(category)"
                          @update:model-value="setCategoryColor(category, $event)"
                        />
                      </div>
                    </template>
                  </UPopover>
                </li>
              </ul>
            </fieldset>
          </div>
        </UCard>
      </div>

      <div class="flex min-w-0 flex-col gap-6">
        <!-- Perfil -->
        <UCard>
          <template #header>
            <h2 class="font-heading text-base font-semibold text-highlighted">
              {{ t('account.profile.title') }}
            </h2>
          </template>
          <UForm
            :schema="profileSchema"
            :state="profile"
            class="flex flex-col gap-4"
            data-testid="profile-form"
            @submit="saveProfile"
          >
            <UFormField name="name" :label="t('auth.name')" required>
              <UInput v-model="profile.name" autocomplete="name" class="w-full" />
            </UFormField>
            <UFormField :label="t('auth.email')" :help="t('account.profile.emailHelp')">
              <UInput :model-value="account.email" disabled class="w-full" />
            </UFormField>
            <UFormField name="timezone" :label="t('account.profile.timezone')">
              <USelectMenu
                v-model="profile.timezone"
                :items="timezones"
                class="w-full"
                virtualize
                data-testid="timezone"
              />
            </UFormField>
            <UFormField :label="t('nav.language')">
              <USelect
                :model-value="locale"
                :items="localeItems"
                class="w-full"
                @update:model-value="setLocale($event as 'es' | 'en')"
              />
            </UFormField>
            <UButton type="submit" :loading="savingProfile" class="self-start">
              {{ t('common.save') }}
            </UButton>
          </UForm>
        </UCard>

        <!-- Seguridad -->
        <UCard>
          <template #header>
            <h2 class="font-heading text-base font-semibold text-highlighted">
              {{ t('account.security.title') }}
            </h2>
          </template>
          <div class="flex flex-col gap-5">
            <ul class="flex flex-col gap-2 text-sm" :aria-label="t('account.security.methods')">
              <li class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-2"
                  ><UIcon name="i-lucide-mail" class="size-4 text-muted" />{{
                    t('account.security.emailPassword')
                  }}</span
                >
                <UBadge
                  :color="account.hasPassword ? 'success' : 'neutral'"
                  variant="outline"
                  :label="t(account.hasPassword ? 'account.security.on' : 'account.security.off')"
                />
              </li>
              <li class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-2"
                  ><UIcon name="i-lucide-chrome" class="size-4 text-muted" />Google</span
                >
                <UBadge
                  :color="account.providers.google ? 'success' : 'neutral'"
                  variant="outline"
                  :label="
                    t(account.providers.google ? 'account.security.linked' : 'account.security.notLinked')
                  "
                />
              </li>
              <li class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-2"
                  ><UIcon name="i-lucide-apple" class="size-4 text-muted" />Apple</span
                >
                <UBadge
                  :color="account.providers.apple ? 'success' : 'neutral'"
                  variant="outline"
                  :label="
                    t(account.providers.apple ? 'account.security.linked' : 'account.security.notLinked')
                  "
                />
              </li>
            </ul>
            <USeparator />
            <UForm
              :schema="passwordSchema"
              :state="password"
              class="flex flex-col gap-4"
              data-testid="password-form"
              @submit="savePassword"
            >
              <p class="text-sm font-medium text-highlighted">
                {{
                  t(account.hasPassword ? 'account.security.change' : 'account.security.create')
                }}
              </p>
              <UAlert v-if="passwordError" color="error" variant="subtle" :title="passwordError" />
              <UFormField
                v-if="account.hasPassword"
                name="currentPassword"
                :label="t('account.security.current')"
                required
              >
                <UInput
                  v-model="password.currentPassword"
                  type="password"
                  autocomplete="current-password"
                  class="w-full"
                />
              </UFormField>
              <UFormField name="newPassword" :label="t('account.security.new')" required>
                <UInput
                  v-model="password.newPassword"
                  type="password"
                  autocomplete="new-password"
                  class="w-full"
                />
              </UFormField>
              <UButton
                type="submit"
                color="neutral"
                variant="outline"
                :loading="savingPassword"
                class="self-start"
              >
                {{ t('account.security.save') }}
              </UButton>
            </UForm>
          </div>
        </UCard>

        <!-- Datos -->
        <UCard>
          <template #header>
            <h2 class="font-heading text-base font-semibold text-highlighted">
              {{ t('account.data.title') }}
            </h2>
          </template>
          <p class="mb-3 text-sm text-muted">{{ t('account.data.description') }}</p>
          <UButton
            to="/api/me/export"
            external
            download
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            data-testid="export-data"
          >
            {{ t('account.data.export') }}
          </UButton>
        </UCard>

        <section
          class="flex flex-col items-start gap-3 rounded-xl border border-error/40 bg-error/5 p-4 sm:p-5"
          aria-labelledby="account-danger-title"
        >
          <h2 id="account-danger-title" class="font-heading text-base font-semibold text-error">
            {{ t('account.danger.title') }}
          </h2>
          <p class="text-sm text-default">{{ t('account.danger.description') }}</p>
          <UButton
            color="error"
            variant="outline"
            icon="i-lucide-trash-2"
            class="bg-default"
            data-testid="delete-account"
            @click="openDelete"
          >
            {{ t('account.danger.delete') }}
          </UButton>
        </section>
      </div>
    </div>

    <UModal v-model:open="deleteOpen" :title="t('account.danger.delete')">
      <template #body>
        <div class="flex flex-col gap-4 text-sm">
          <p>{{ t('account.danger.consequences') }}</p>
          <div v-if="plan && (plan.deleted.length || plan.transferred.length)" class="flex flex-col gap-2">
            <p v-if="plan.deleted.length" data-testid="plan-deleted">
              <strong>{{ t('account.danger.calendarsDeleted') }}</strong>
              {{ plan.deleted.map((c) => c.name).join(', ') }}
            </p>
            <p v-if="plan.transferred.length" data-testid="plan-transferred">
              <strong>{{ t('account.danger.calendarsTransferred') }}</strong>
              {{
                plan.transferred
                  .map((c) => t('account.danger.transferTo', { calendar: c.name, name: c.to.name }))
                  .join(', ')
              }}
            </p>
          </div>
          <UAlert v-if="deleteError" color="error" variant="subtle" :title="deleteError" />
          <UFormField :label="t('account.danger.confirmLabel', { email: account?.email ?? '' })">
            <UInput
              v-model="deleteConfirm"
              type="email"
              autocomplete="off"
              class="w-full"
              data-testid="delete-confirm"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="ghost" @click="deleteOpen = false">
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            color="error"
            :disabled="!canDelete"
            :loading="deleting"
            data-testid="delete-account-confirm"
            @click="deleteAccount"
          >
            {{ t('account.danger.deleteForever') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
