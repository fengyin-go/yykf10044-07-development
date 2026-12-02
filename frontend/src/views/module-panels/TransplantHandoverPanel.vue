<template>
  <section class="ho-module-panel ho-transplant-panel" data-testid="transplant-handover-panel">
    <header class="ho-panel-head">
      <div>
        <h3>两地移栽交接（起苗 → 接栽）</h3>
        <p class="ho-panel-desc">
          上方表格保留移出 / 移入样地登记；完整的两地交接在独立的「移栽交接」办理台中按<strong>同一移栽号</strong>接续：
          起苗实测时间、随车夜班当面签收运输、在途补水授权与实报、A1 返栽 / A3 接栽离线回执、可核验依据认定唯一实际地点、苗木标记接手。
        </p>
      </div>
      <div class="ho-panel-actions">
        <RouterLink class="btn primary" to="/handover" data-testid="transplant-panel-open">打开移栽交接</RouterLink>
        <RouterLink class="btn" to="/m" data-testid="transplant-panel-phones">田间手机端入口</RouterLink>
      </div>
    </header>

    <div v-if="orders.length" class="ho-transplant-links">
      <article v-for="order in orders" :key="order.no" class="ho-transplant-link-card" :data-testid="`transplant-ho-card-${order.no}`">
        <div>
          <strong><RouterLink :to="`/handover/${encodeURIComponent(order.no)}`">{{ order.no }}</RouterLink></strong>
          <span>{{ order.seedlingCode }}｜{{ order.originPlot }} → {{ order.destinationPlot }}｜{{ order.originKeeper }} / {{ order.courier }}</span>
        </div>
        <span class="ho-badge" :class="statusClass(order.status)">{{ order.status }}</span>
        <RouterLink class="link" :to="`/m/a3/${encodeURIComponent(order.no)}`">A3 手机</RouterLink>
      </article>
    </div>
    <p v-else class="ho-empty-panel" data-testid="transplant-panel-empty">
      尚未建立两地交接单。点击「打开移栽交接」登记 N17：A1 起苗送 A3，A1 保育员与随车夜班登记在同一移栽号。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import { listOrders } from '@/handover/store'
import type { HandoverStatus } from '@/handover/types'

const orders = computed(() => listOrders())

function statusClass(status: HandoverStatus): string {
  if (status === '已交接') return 'ho-badge--ok'
  if (status === '在途') return 'ho-badge--info'
  if (status === '待认定' || status === '待交接') return 'ho-badge--warn'
  return 'ho-badge--muted'
}
</script>
