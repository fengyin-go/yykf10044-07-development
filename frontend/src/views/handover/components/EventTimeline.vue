<template>
  <section class="ho-timeline" data-testid="ho-timeline">
    <h4 class="ho-subtitle">交接事件流水（按原移栽号留痕）</h4>
    <ol class="ho-event-list">
      <li v-for="(event, index) in [...events].reverse()" :key="`${event.at}-${index}`" class="ho-event-item">
        <span class="ho-event-dot" aria-hidden="true"></span>
        <div class="ho-event-body">
          <div class="ho-event-head">
            <strong>{{ event.action }}</strong>
            <span class="ho-event-actor">{{ event.actor }}</span>
            <time :datetime="event.at" data-testid="ho-event-time">{{ formatDateTime(event.at) }}</time>
          </div>
          <p class="ho-event-detail">{{ event.detail }}</p>
        </div>
      </li>
      <li v-if="!events.length" class="ho-empty-line">暂无事件</li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { formatDateTime, type HandoverEvent } from '@/handover/types'

defineProps<{ events: HandoverEvent[] }>()
</script>
