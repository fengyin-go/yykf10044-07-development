<template>
  <section class="ho-module-panel ho-water-panel" data-testid="water-handover-panel">
    <header class="ho-panel-head">
      <div>
        <h3>移栽在途补水 · 领取与实报（关联原移栽号）</h3>
        <p class="ho-panel-desc">
          途中实浇的水在任何地点尚未接栽时即单独入账；每条记录保留实测时间、签发人、批准人与实际经手人。
          授权仅限该趟在途期间，同一移栽号的补水只结算一次。
        </p>
      </div>
      <RouterLink class="btn" to="/handover" data-testid="water-panel-open-handover">去移栽交接办理签发 / 预授权</RouterLink>
    </header>

    <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

    <div v-if="tasks.length" class="ho-water-task-list">
      <WaterTaskCard
        v-for="entry in tasks"
        :key="`${entry.order.no}-${entry.task.id}`"
        :order="entry.order"
        :task="entry.task"
        @changed="emit('changed')"
      />
    </div>
    <div v-else class="ho-empty-panel" data-testid="water-panel-empty">
      还没有关联移栽号的途中补水任务。请先在「移栽交接」中完成起苗与出车签收，由 A1 预授权或随车夜班直接签发 2 升补水。
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import NoticeBar from '../handover/components/NoticeBar.vue'
import WaterTaskCard from '../handover/components/WaterTaskCard.vue'
import { listOrders } from '@/handover/store'
import { useHandoverAction } from '@/handover/useAction'

const emit = defineEmits<{ changed: [] }>()
const { notice } = useHandoverAction()

const tasks = computed(() =>
  listOrders().flatMap((order) => order.waters.map((task) => ({ order, task }))),
)
</script>
