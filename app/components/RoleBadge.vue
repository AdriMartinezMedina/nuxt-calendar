<script setup lang="ts">
import type { CalendarRole } from '~~/shared/types/api'

defineProps<{ role: CalendarRole }>()
const { t } = useI18n()

const ICONS: Record<CalendarRole, string> = {
  owner: 'i-lucide-crown',
  editor: 'i-lucide-pencil',
  viewer: 'i-lucide-eye',
}
</script>

<template>
  <UBadge
    :label="t(`roles.${role}`)"
    :icon="ICONS[role]"
    color="neutral"
    variant="subtle"
    class="rounded-md"
  />
</template>
