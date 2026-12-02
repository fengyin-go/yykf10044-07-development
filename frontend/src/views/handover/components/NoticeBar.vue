<template>
  <Transition name="notice">
    <div v-if="notice" class="ho-notice" :class="`ho-notice--${notice.tone}`" role="status" data-testid="ho-notice">
      <span class="ho-notice-icon" aria-hidden="true">{{ notice.tone === 'success' ? '✓' : notice.tone === 'error' ? '!' : 'i' }}</span>
      <span class="ho-notice-text" data-testid="ho-notice-text">{{ notice.text }}</span>
      <button type="button" class="ho-notice-close" aria-label="关闭提示" @click="$emit('close')">×</button>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import type { Notice } from '@/handover/useAction'

defineProps<{ notice: Notice | null }>()
defineEmits<{ close: [] }>()
</script>
