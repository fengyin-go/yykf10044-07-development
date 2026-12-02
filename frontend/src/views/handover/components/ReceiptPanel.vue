<template>
  <article
    class="ho-receipt-panel"
    :class="{ 'is-effective': receipt?.effective, 'is-invalid': receipt && !receipt.effective && receipt.status === '未生效' }"
    :data-testid="`receipt-panel-${kind}`"
    :data-kind="kind"
  >
    <header class="ho-card-head">
      <div>
        <h4 class="ho-card-title">
          {{ kind === '接栽' ? `${order.destinationPlot} 拟接栽回执` : `${order.originPlot} 拟返栽回执` }}
          <span
            v-if="receipt"
            class="ho-badge"
            :class="receipt.effective ? 'ho-badge--ok' : receipt.status === '未生效' ? 'ho-badge--bad' : 'ho-badge--warn'"
            :data-testid="`receipt-status-${kind}`"
          >
            {{ receipt.status }}
          </span>
          <span v-else class="ho-badge ho-badge--muted">尚未记录</span>
        </h4>
        <p class="ho-card-sub">
          地点 <strong :data-testid="`receipt-site-${kind}`">{{ site }}</strong>
          ｜原移栽号 <code>{{ order.no }}</code>
          <span v-if="receipt">｜回执号 <code :data-testid="`receipt-id-${kind}`">{{ receipt.id }}</code></span>
        </p>
      </div>
      <span class="ho-phone-tag">{{ kind === '接栽' ? 'A3 手机端' : 'A1 手机端' }}</span>
    </header>

    <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

    <div v-if="receipt?.effective" class="ho-effective-banner" data-testid="receipt-effective-banner">
      <strong>✓ 生效回执：{{ receipt.site }}「{{ receipt.kind }}」是 N17 唯一实际接收地点</strong>
      <span>提交人 {{ receipt.reporter }}；核验依据 {{ receipt.evidenceCode }}；核验时间 {{ formatDateTime(receipt.verifiedAt) }}；记录时间 {{ formatDateTime(receipt.recordedAt) }}</span>
    </div>
    <div v-else-if="receipt?.status === '未生效'" class="ho-invalid-banner" data-testid="receipt-invalid-banner">
      <strong>未生效回执（另一路依据）</strong>
      <span :data-testid="`receipt-invalid-reason-${kind}`">{{ receipt.invalidReason }}</span>
    </div>
    <div v-else-if="receipt" class="ho-draft-banner" data-testid="receipt-draft-banner">
      已在手机离线记录（{{ formatDateTime(receipt.recordedAt) }}）。提交可核验的接收依据并通过核验后，才可能认定实际地点。
    </div>

    <div v-if="receipt?.verified && !receipt.effective" class="ho-actions">
      <button type="button" class="btn primary" :data-testid="`receipt-declare-${kind}`" @click="onDeclare">
        认定{{ site }}「{{ kind }}」为实际管护地点
      </button>
    </div>

    <fieldset class="ho-receipt-form" :disabled="receipt?.effective">
      <label class="ho-field">
        <span>提交人（{{ site }} 接收责任人）</span>
        <input v-model="reporter" type="text" :data-testid="`receipt-reporter-${kind}`" :placeholder="defaultReporter" />
      </label>
      <label class="ho-field">
        <span>接收依据类型</span>
        <select v-model="evidenceType" :data-testid="`receipt-evidence-type-${kind}`">
          <option value="">请选择依据类型（可核验）</option>
          <option value="签收核验码">签收核验码</option>
          <option value="现场回执凭证">现场回执凭证编号</option>
          <option value="接收实测编号">接收实测编号</option>
          <option value="现场照片编号">现场照片编号</option>
        </select>
      </label>
      <label class="ho-field ho-field--wide">
        <span>可核验接收依据（核验码 / 凭证编号）</span>
        <input v-model="evidenceCode" type="text" :data-testid="`receipt-evidence-code-${kind}`" placeholder="例如 A3-RECV-20261202-01" />
      </label>
      <label class="ho-field ho-field--wide">
        <span>依据说明（可选）</span>
        <input v-model="evidenceNote" type="text" :data-testid="`receipt-evidence-note-${kind}`" placeholder="现场核对苗木编号 N17 与移栽号一致" />
      </label>
      <div class="ho-actions">
        <button type="button" class="btn" :data-testid="`receipt-save-${kind}`" @click="onSaveOffline">
          离线保存拟{{ kind }}回执
        </button>
        <button type="button" class="btn primary" :data-testid="`receipt-submit-verify-${kind}`" @click="onSubmitVerify">
          提交可核验接收依据并核验
        </button>
        <button v-if="receipt && !receipt.verified && !receipt.effective" type="button" class="btn ghost" :data-testid="`receipt-verify-only-${kind}`" @click="onVerifyOnly">
          核验已保存依据
        </button>
      </div>
    </fieldset>

    <div v-if="receipt?.effective" class="ho-local-work" :data-testid="`local-work-zone-${kind}`">
      <label class="ho-field ho-field--wide">
        <span>{{ site }} 当地管护作业（凭生效回执办理）</span>
        <input v-model="localWork" type="text" :data-testid="`local-work-input-${kind}`" placeholder="例如：定植覆土、浇定根水" />
      </label>
      <button type="button" class="btn primary" :data-testid="`local-work-claim-${kind}`" @click="onClaimLocalWork">领取当地作业</button>
    </div>
    <p v-else-if="receipt" class="ho-hint" :data-testid="`local-work-blocked-${kind}`">
      未生效回执不能领取 {{ site }} 当地作业；途中补水也不会因改成{{ kind === '接栽' ? '返栽' : '接栽' }}而重办。
    </p>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import NoticeBar from './NoticeBar.vue'
import { claimLocalWork, declareActualLocation, saveReceipt, submitReceipt, verifyReceipt } from '@/handover/service'
import { useHandoverAction } from '@/handover/useAction'
import { formatDateTime, type HandoverOrder, type ReceiptKind } from '@/handover/types'

const props = defineProps<{ order: HandoverOrder; kind: ReceiptKind }>()
const emit = defineEmits<{ changed: [] }>()

const { notice, run } = useHandoverAction(() => emit('changed'))

const site = computed(() => (props.kind === '接栽' ? props.order.destinationPlot : props.order.originPlot))
const receipt = computed(() => props.order.receipts.find((item) => item.kind === props.kind) ?? null)
const defaultReporter = computed(() =>
  props.kind === '接栽' ? `${props.order.destinationPlot}接收人` : props.order.originKeeper || `${props.order.originPlot}保育员`,
)

const reporter = ref(receipt.value?.reporter || defaultReporter.value)
const evidenceType = ref(receipt.value?.evidenceType || '签收核验码')
const evidenceCode = ref(receipt.value?.evidenceCode || '')
const evidenceNote = ref(receipt.value?.evidenceNote || '')
const localWork = ref('')

function payload() {
  return {
    kind: props.kind,
    reporter: reporter.value,
    evidenceType: evidenceType.value,
    evidenceCode: evidenceCode.value,
    evidenceNote: evidenceNote.value,
  }
}

function onSaveOffline() {
  void run(() => saveReceipt(props.order.no, payload()))
}

function onSubmitVerify() {
  void run(() => submitReceipt(props.order.no, payload()))
}

function onVerifyOnly() {
  if (!receipt.value) return
  void run(() => verifyReceipt(props.order.no, receipt.value!.id, { evidenceCode: evidenceCode.value, evidenceType: evidenceType.value, evidenceNote: evidenceNote.value, reporter: reporter.value }))
}

function onDeclare() {
  if (!receipt.value) return
  void run(() => declareActualLocation(props.order.no, receipt.value!.id))
}

function onClaimLocalWork() {
  if (!receipt.value) return
  void run(() => claimLocalWork(props.order.no, receipt.value!.id, localWork.value))
  localWork.value = ''
}
</script>
