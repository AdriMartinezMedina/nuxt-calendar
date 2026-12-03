<script setup lang="ts">
import type { AvailabilityStatus } from '~~/shared/types/api'

defineProps<{ status: AvailabilityStatus }>()
const { t } = useI18n()

const COLORS = { available: 'success', busy: 'warning', dnd: 'error' } as const
const ICONS = {
  available: 'i-lucide-circle-check',
  busy: 'i-lucide-clock',
  dnd: 'i-lucide-bell-off',
} as const
</script>

<template>
  <UBadge
    :color="COLORS[status]"
    variant="subtle"
    :icon="ICONS[status]"
    :label="t(`availability.status.${status}`)"
    :data-status="status"
    data-testid="availability-chip"
  />
</template>
