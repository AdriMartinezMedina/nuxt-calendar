<script setup lang="ts">
import { EVENT_CATEGORIES } from '~~/shared/constants'
import type { EventColorMode, MemberDTO, UserPreferences } from '~~/shared/types/api'
import { categoryColor } from '~~/shared/utils/preferences'

/** Leyenda de lo que significa cada color cuando se colorea por persona o por categoría. */
const props = defineProps<{
  mode: EventColorMode
  members: MemberDTO[]
  categoryColors: UserPreferences['categoryColors']
}>()
const { t } = useI18n()
const { user } = useUserSession()

const items = computed(() => {
  if (props.mode === 'member') {
    return props.members.map((m) => ({
      key: m.userId,
      label: m.userId === user.value?.id ? t('views.filterMine') : m.name,
      color: m.color,
    }))
  }
  if (props.mode === 'category') {
    return EVENT_CATEGORIES.map((category) => ({
      key: category,
      label: t(`events.categories.${category}`),
      color: categoryColor(category, props.categoryColors),
    }))
  }
  return []
})
</script>

<template>
  <ul
    v-if="items.length > 1"
    class="-mt-1 mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
    :aria-label="t('colors.legend')"
    data-testid="color-legend"
  >
    <li v-for="item in items" :key="item.key" class="flex shrink-0 items-center gap-1.5">
      <span class="size-2.5 rounded-full" :style="{ backgroundColor: item.color }" aria-hidden="true" />
      {{ item.label }}
    </li>
  </ul>
</template>
