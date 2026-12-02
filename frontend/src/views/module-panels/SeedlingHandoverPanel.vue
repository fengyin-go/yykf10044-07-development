<template>
  <section class="ho-module-panel ho-marker-panel" data-testid="seedling-handover-panel">
    <header class="ho-panel-head">
      <div>
        <h3>苗木标记 · 凭两地接栽回执办理实际管护交接</h3>
        <p class="ho-panel-desc">
          只有提交并通过可核验依据的生效回执才能认定实际管护地点；苗木标记接手时自动关联原移栽号下已办补水，
          交接包交给实际接收人查验。另一路回执保留为未生效依据，不能领取当地作业。
        </p>
      </div>
      <RouterLink class="btn" to="/handover" data-testid="seedling-panel-open-handover">查看移栽交接办理台</RouterLink>
    </header>

    <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

    <div v-if="orders.length" class="ho-marker-cards">
      <article
        v-for="order in orders"
        :key="order.no"
        class="ho-marker-card"
        :class="{ 'is-transferred': order.status === '已交接' }"
        :data-testid="`marker-card-${order.no}`"
      >
        <header class="ho-card-head">
          <div>
            <h4 class="ho-card-title">
              苗木标记 <code data-testid="marker-seedling">{{ order.seedlingCode }}</code>
              <span class="ho-badge" :class="order.status === '已交接' ? 'ho-badge--ok' : 'ho-badge--warn'" data-testid="marker-order-status">{{ order.status }}</span>
            </h4>
            <p class="ho-card-sub">原移栽号 <code data-testid="marker-original-no">{{ order.no }}</code>｜路线 {{ order.originPlot }} → {{ order.destinationPlot }}</p>
          </div>
          <span class="ho-care-location" :data-testid="`marker-care-${order.no}`">
            实际管护地点：<strong>{{ order.actualCarePlot ?? '尚未认定' }}</strong>
          </span>
        </header>

        <div class="ho-marker-receipts">
          <div
            v-for="receipt in order.receipts"
            :key="receipt.id"
            class="ho-marker-receipt-row"
            :class="{ 'is-effective': receipt.effective, 'is-invalid': receipt.status === '未生效' }"
            :data-testid="`marker-receipt-${receipt.kind}`"
          >
            <span class="ho-receipt-chip" :class="receipt.effective ? 'is-effective' : receipt.status === '未生效' ? 'is-invalid' : ''">
              {{ receipt.site }}「{{ receipt.kind }}」· {{ receipt.status }}
            </span>
            <span class="ho-marker-receipt-meta">
              {{ receipt.reporter }}<template v-if="receipt.evidenceCode">｜依据 {{ receipt.evidenceCode }}</template>
            </span>
            <span v-if="receipt.status === '未生效'" class="ho-invalid-text" :data-testid="`marker-invalid-${receipt.kind}`">{{ receipt.invalidReason }}</span>
          </div>
          <p v-if="!order.receipts.length" class="ho-empty-line">两地回执尚未提交（A3 拟接栽 / A1 拟返栽可在各自手机离线记录）。</p>
        </div>

        <div class="ho-marker-water-link" data-testid="marker-water-link">
          关联原号补水：
          <template v-if="order.waters.length">
            <span v-for="task in order.waters" :key="task.id" class="ho-water-chip" :data-testid="`marker-water-${task.id}`">
              {{ task.actualLiters ?? task.liters }} 升 · {{ task.kind }} · 批准人 {{ task.approver }} · 经手人 {{ task.handler }} ·
              实测 {{ formatDateTime(task.actualAt) || '未实报' }} · {{ task.settled ? '已结算一次' : '未结算' }}
            </span>
          </template>
          <span v-else class="ho-sub-text">暂无</span>
        </div>

        <div class="ho-actions ho-marker-actions">
          <button
            type="button"
            class="btn primary"
            :data-testid="`marker-takeover-${order.no}`"
            :disabled="!effectiveOf(order)"
            @click="onTakeover(order.no)"
          >
            {{ order.status === '已交接' ? '已接手：重新同步管护记录' : `凭生效${effectiveKind(order)}回执接手管护` }}
          </button>
          <button type="button" class="btn" :data-testid="`marker-inspect-${order.no}`" @click="openPackage(order)">
            实际接收人查验交接包
          </button>
          <RouterLink class="btn ghost" :to="`/m/a3/${encodeURIComponent(order.no)}`">A3 手机回执</RouterLink>
        </div>
        <p v-if="order.markerTransferredAt" class="ho-transfer-done" data-testid="marker-transfer-done">
          ✓ 已于 {{ formatDateTime(order.markerTransferredAt) }} 由 {{ order.actualReceiver }} 凭生效回执接手，
          N17 当前归 <strong>{{ order.actualCarePlot }}</strong> 管护；苗木标记表已写入「当前管护地点 / 关联移栽号」。
        </p>
      </article>
    </div>
    <div v-else class="ho-empty-panel" data-testid="seedling-panel-empty">
      还没有移栽交接单。N17 的两地交接在「移栽记录 / 移栽交接」中建立后，这里会凭生效回执办理接手。
    </div>

    <PackageModal :order="packageOrder" :open="packageOpen" @close="packageOpen = false" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import NoticeBar from '../handover/components/NoticeBar.vue'
import PackageModal from '../handover/components/PackageModal.vue'
import { listOrders } from '@/handover/store'
import { transferMarker } from '@/handover/service'
import { useHandoverAction } from '@/handover/useAction'
import { formatDateTime, type HandoverOrder, type HandoverReceipt } from '@/handover/types'

const emit = defineEmits<{ changed: [] }>()
const { notice, run } = useHandoverAction(() => emit('changed'))

const orders = computed(() => listOrders())
const packageOpen = ref(false)
const packageOrder = ref<HandoverOrder | null>(null)

function effectiveOf(order: HandoverOrder): HandoverReceipt | null {
  return order.receipts.find((r) => r.id === order.effectiveReceiptId && r.effective) ?? null
}

function effectiveKind(order: HandoverOrder): string {
  return effectiveOf(order)?.kind ?? ''
}

function onTakeover(no: string) {
  void run(() => transferMarker(no))
}

function openPackage(order: HandoverOrder) {
  packageOrder.value = order
  packageOpen.value = true
}
</script>
