<template>
  <article class="ho-water-card" :data-testid="`water-task-${task.id}`" :data-settled="String(task.settled)">
    <header class="ho-card-head">
      <div>
        <h4 class="ho-card-title">
          途中补水 · {{ task.scope }}
          <span class="ho-badge" :class="waterStatusClass">{{ task.status }}</span>
          <span v-if="task.settled" class="ho-badge ho-badge--ok">只结算一次</span>
        </h4>
        <p class="ho-card-sub">
          作业号 <code data-testid="water-task-id">{{ task.id }}</code>
          ｜原移栽号 <code data-testid="water-original-no">{{ task.handoverNo }}</code>
          ｜苗木 <code>{{ task.seedlingCode }}</code>
        </p>
      </div>
      <span class="ho-auth-kind" :data-testid="`water-kind-${task.id}`">{{ task.kind }}</span>
    </header>

    <dl class="ho-meta-grid">
      <div><dt>签发人</dt><dd data-testid="water-issuer">{{ task.issuer }}</dd></div>
      <div><dt>批准人</dt><dd data-testid="water-approver">{{ task.approver }}</dd></div>
      <div><dt>实际经手人</dt><dd data-testid="water-handler-name">{{ task.handler }}</dd></div>
      <div><dt>授权水量</dt><dd>{{ task.liters }} 升（本趟一次）</dd></div>
      <div><dt>签发时间</dt><dd>{{ formatDateTime(task.issuedAt) }}</dd></div>
      <div><dt>领取时间</dt><dd data-testid="water-claim-at">{{ formatDateTime(task.claimAt) || '尚未领取' }}</dd></div>
      <div><dt>实测时间</dt><dd data-testid="water-actual-at">{{ formatDateTime(task.actualAt) || '尚未实报' }}</dd></div>
      <div><dt>实浇水量</dt><dd data-testid="water-actual-liters">{{ task.actualLiters ?? '—' }} 升</dd></div>
    </dl>

    <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

    <div v-if="!task.settled" class="ho-water-form">
      <label class="ho-field">
        <span>实报浇水量（升）</span>
        <input v-model="liters" type="number" min="0.1" step="0.1" data-testid="water-amount" />
      </label>
      <label class="ho-field">
        <span>浇水实测时间</span>
        <input v-model="actualAt" type="datetime-local" data-testid="water-actual-time" />
      </label>
      <label class="ho-field ho-field--wide">
        <span>实际经手人</span>
        <input v-model="handler" type="text" data-testid="water-handler" :placeholder="order.courier" />
      </label>
      <div class="ho-actions">
        <button type="button" class="btn" data-testid="water-claim" @click="onClaim">从浇水日志领取</button>
        <button type="button" class="btn primary" data-testid="water-report" @click="onReport">实报登记执行</button>
        <button type="button" class="btn primary ho-btn-strong" data-testid="water-claim-report" @click="onClaimReport">
          领取并实报 {{ liters || task.liters }} 升（本地保存）
        </button>
      </div>
      <p class="ho-hint">保存后立即单独写入浇水日志并落本机存储；退出页面重开仍可查批准人与经手人。重复实报会被拒绝，不能因改成返栽而重办。</p>
    </div>

    <div v-else class="ho-settled-banner" data-testid="water-settled-banner">
      <strong>✓ 已实报并入账浇水日志（日志行 #{{ task.waterRowId ?? '—' }}）</strong>
      <span>
        {{ task.actualLiters }} 升已于 {{ formatDateTime(task.actualAt) }} 由 {{ task.handler }} 实浇；
        签发人 {{ task.issuer }}、批准人 {{ task.approver }}；关联原移栽号 {{ task.handoverNo }}，本趟只结算一次。
      </span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import NoticeBar from './NoticeBar.vue'
import { claimWater, reportWater } from '@/handover/service'
import { useHandoverAction } from '@/handover/useAction'
import { formatDateTime, nowLocalInput, type HandoverOrder, type WaterTask } from '@/handover/types'

const props = defineProps<{ order: HandoverOrder; task: WaterTask }>()
const emit = defineEmits<{ changed: [] }>()

const { notice, run } = useHandoverAction(() => emit('changed'))

const liters = ref(String(props.task.liters ?? 2))
const actualAt = ref(nowLocalInput())
const handler = ref(props.task.handler || props.order.courier)

const waterStatusClass = computed(() => {
  if (props.task.status === '已实报结算') return 'ho-badge--ok'
  if (props.task.status === '已领取') return 'ho-badge--warn'
  return 'ho-badge--info'
})

function onClaim() {
  void run(() => claimWater(props.order.no, props.task.id))
}

function onReport() {
  void run(() =>
    reportWater(props.order.no, {
      taskId: props.task.id,
      liters: Number(liters.value),
      at: actualAt.value,
      handler: handler.value,
    }),
  )
}

function onClaimReport() {
  // reportWater 在未领取时会自动补记领取时间，等价于「领取并实报」一步本地保存。
  void run(() =>
    reportWater(props.order.no, {
      taskId: props.task.id,
      liters: Number(liters.value),
      at: actualAt.value,
      handler: handler.value,
    }),
  )
}
</script>
