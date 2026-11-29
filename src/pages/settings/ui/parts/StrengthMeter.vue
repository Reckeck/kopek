<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { passwordStrength } from '@/shared/lib/vault-password'

/** Three bars and a word under a new password (boards 395406, 394527): weak fills one, medium two, strong three. */
const props = defineProps<{ password: string }>()
const { t } = useI18n()
const STEPS = { weak: 1, medium: 2, strong: 3 } as const
const strength = computed(() => (props.password ? passwordStrength(props.password).strength : null))
const filled = computed(() => (strength.value ? STEPS[strength.value] : 0))
const tone = computed(() => (strength.value === 'strong' ? 'bg-success' : strength.value === 'medium' ? 'bg-warning' : 'bg-destructive'))
const word = computed(() => (strength.value === 'strong' ? 'text-success' : strength.value === 'medium' ? 'text-warning' : 'text-destructive'))
</script>

<template>
  <div class="flex items-center gap-1" aria-live="polite" data-strength>
    <span v-for="step in 3" :key="step" class="h-1 flex-1 rounded-full" :class="step <= filled ? tone : 'bg-muted'" />
    <span class="min-w-14 text-right text-xs" :class="word">{{ strength ? t(`settingsScreen.password.${strength}`) : '' }}</span>
  </div>
</template>
