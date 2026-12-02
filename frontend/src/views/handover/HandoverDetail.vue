<template>
  <section class="page ho-detail-page" data-testid="handover-detail">
    <template v-if="order">
      <header class="page-head ho-detail-head">
        <div>
          <p class="ho-crumb"><RouterLink to="/handover">移栽交接</RouterLink> / 办理台</p>
          <h2>
            移栽号 <code class="ho-no-code" data-testid="ho-detail-no">{{ order.no }}</code>
            <span class="ho-badge" :class="statusClass(order.status)" data-testid="ho-detail-status">{{ order.status }}</span>
          </h2>
          <p class="page-desc">
            苗木 <strong data-testid="ho-detail-seedling">{{ order.seedlingCode }}</strong>
            （{{ order.seedlingName || '名称待补' }}）：
            <strong data-testid="ho-detail-route">{{ order.originPlot }} 起苗 → {{ order.destinationPlot }} 送达</strong>
            ｜A1 保育员 <strong>{{ order.originKeeper }}</strong>｜随车夜班 <strong>{{ order.courier }}</strong>
          </p>
        </div>
        <div class="page-actions">
          <RouterLink class="btn" :to="`/m/a1/${encodeURIComponent(order.no)}`" data-testid="detail-phone-a1">A1 手机页</RouterLink>
          <RouterLink class="btn" :to="`/m/courier/${encodeURIComponent(order.no)}`" data-testid="detail-phone-courier">夜班手机页</RouterLink>
          <RouterLink class="btn" :to="`/m/a3/${encodeURIComponent(order.no)}`" data-testid="detail-phone-a3">A3 手机页</RouterLink>
        </div>
      </header>

      <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

      <!-- 阶段条：按原号核对关键实测时间 -->
      <ol class="ho-stepper" data-testid="ho-stepper">
        <li v-for="stage in stages" :key="stage.key" class="ho-step" :class="{ 'is-done': stage.done }" :data-testid="`step-${stage.key}`">
          <span class="ho-step-dot">{{ stage.done ? '✓' : stage.index }}</span>
          <div class="ho-step-body">
            <strong>{{ stage.title }}</strong>
            <time v-if="stage.at" :data-testid="`step-${stage.key}-at`">{{ formatDateTime(stage.at) }}</time>
            <span v-else class="ho-step-todo">待办理</span>
            <small v-if="stage.actor">{{ stage.actor }}</small>
          </div>
        </li>
      </ol>

      <div class="ho-role-grid">
        <!-- A1 保育员 -->
        <section class="ho-role-card" data-testid="role-a1-desk">
          <header class="ho-role-head ho-role-head--a1">
            <h3>① A1 保育员（起苗 / 交车前授权）</h3>
            <button type="button" class="link" :data-testid="`offline-a1`" @click="toggleOffline('a1')">
              {{ order.offline.a1 ? '恢复在线' : '模拟 A1 离线' }}
            </button>
          </header>
          <p class="ho-role-person">责任人：{{ order.originKeeper }}<span v-if="order.offline.a1" class="ho-offline-tag">● 已离线（本机仍可保存）</span></p>

          <fieldset class="ho-role-form">
            <label class="ho-field">
              <span>起苗实测时间</span>
              <input v-model="liftAt" type="datetime-local" data-testid="lift-time" />
            </label>
            <label class="ho-field">
              <span>起苗办理人</span>
              <input v-model="liftActor" type="text" data-testid="lift-actor" />
            </label>
            <button type="button" class="btn primary ho-block-btn" data-testid="ho-lift" :disabled="!!order.liftedAt" @click="onLift">
              {{ order.liftedAt ? `起苗已办理（${formatDateTime(order.liftedAt)}）` : '办理起苗 · 记录起苗实测时间' }}
            </button>
          </fieldset>

          <div class="ho-divider"></div>

          <fieldset class="ho-role-form">
            <label class="ho-field">
              <span>交车前预授权本次途中补水（升，限一次）</span>
              <input v-model.number="preauthLiters" type="number" min="0.1" step="0.1" data-testid="preauth-amount" />
            </label>
            <button type="button" class="btn ho-block-btn" data-testid="ho-preauth" :disabled="order.waters.length > 0 || !!order.transportSignedAt" @click="onPreauth">
              A1 交车前把这一次补水预授权给夜班
            </button>
            <p class="ho-hint">预授权后批准人记为 A1 保育员，实际经手人为随车夜班；出车签收后 A1 离线即不能再授权。</p>
          </fieldset>
        </section>

        <!-- 随车夜班 -->
        <section class="ho-role-card" data-testid="role-courier-desk">
          <header class="ho-role-head ho-role-head--courier">
            <h3>② 随车夜班（签收运输 / 在途补水）</h3>
            <button type="button" class="link" :data-testid="`offline-courier`" @click="toggleOffline('courier')">
              {{ order.offline.courier ? '恢复在线' : '模拟夜班离线' }}
            </button>
          </header>
          <p class="ho-role-person">当班：{{ order.courier }}</p>

          <fieldset class="ho-role-form">
            <label class="ho-check">
              <input v-model="signConfirmed" type="checkbox" data-testid="sign-confirm" />
              <span>当面核对苗木编号 <code>{{ order.seedlingCode }}</code> 与移栽号 <code>{{ order.no }}</code> 一致</span>
            </label>
            <label class="ho-field">
              <span>签收人</span>
              <input v-model="signer" type="text" data-testid="signer-name" />
            </label>
            <button type="button" class="btn primary ho-block-btn" data-testid="ho-sign" :disabled="!!order.transportSignedAt" @click="onSign">
              {{ order.transportSignedAt ? `运输已签收（${formatDateTime(order.transportSignedAt)}）` : '出车时随车夜班当面签收运输' }}
            </button>
            <p class="ho-hint">签收即建立原运输记录锚点；A3 迟到的实收与两地回执都回到这个移栽号。</p>
          </fieldset>

          <div class="ho-divider"></div>

          <fieldset class="ho-role-form">
            <label class="ho-field">
              <span>夜班直接签发途中补水水量（升）</span>
              <input v-model.number="directLiters" type="number" min="0.1" step="0.1" data-testid="direct-amount" />
            </label>
            <button type="button" class="btn ho-block-btn" data-testid="ho-direct" :disabled="order.waters.length > 0 || !order.transportSignedAt" @click="onDirect">
              夜班直接签发限于途中补水的作业
            </button>
            <p class="ho-hint">直接签发时签发人=批准人=夜班；与 A1 预授权二选一，同一趟只办一次 2 升。</p>
          </fieldset>
        </section>

        <!-- A3 接收方 -->
        <section class="ho-role-card" data-testid="role-a3-desk">
          <header class="ho-role-head ho-role-head--a3">
            <h3>③ A3 接收方（拟接栽 / 核验依据）</h3>
            <button type="button" class="link" :data-testid="`offline-a3`" @click="toggleOffline('a3')">
              {{ order.offline.a3 ? '恢复在线' : '模拟 A3 离线' }}
            </button>
          </header>
          <p class="ho-role-person">送达样地：{{ order.destinationPlot }}；A3 在苗木到场并提交可核验接收依据前不能签收实地管护。</p>
          <RouterLink class="btn primary ho-block-btn" :to="`/m/a3/${encodeURIComponent(order.no)}`" data-testid="detail-open-a3-form">
            到 A3 手机页提交拟接栽回执
          </RouterLink>
          <p class="ho-hint">也可在下方「两地回执」面板直接填写并核验；回执可先离线保存为拟回执。</p>
        </section>
      </div>

      <!-- 补水任务执行与追溯 -->
      <section class="ho-section" data-testid="ho-water-section">
        <h3 class="ho-section-title">在途补水：领取、实报与批准/经手追溯</h3>
        <WaterTaskCard v-for="task in order.waters" :key="task.id" :order="order" :task="task" />
        <div v-if="!order.waters.length" class="ho-empty-panel" data-testid="ho-water-empty">
          本趟还没有补水授权：可由 A1 交车前预授权，或出车后由随车夜班直接签发。
        </div>
      </section>

      <!-- 两地回执 -->
      <section class="ho-section" data-testid="ho-receipts-section">
        <h3 class="ho-section-title">两地接栽回执（A3 接栽 / A1 返栽）与认定</h3>
        <div class="ho-receipt-grid">
          <ReceiptPanel :order="order" kind="接栽" />
          <ReceiptPanel :order="order" kind="返栽" />
        </div>
        <div v-if="conflict" class="ho-conflict" data-testid="ho-conflict">
          两地依据均通过核验，存在两条竞争路线：请在对应回执上点击「认定为实际管护地点」，只能认定一个实际地点。
        </div>
      </section>

      <!-- 苗木标记接手 -->
      <section class="ho-section ho-marker-section" data-testid="detail-marker-section">
        <h3 class="ho-section-title">苗木标记：凭生效回执办理实际管护交接</h3>
        <div class="ho-marker-desk">
          <div class="ho-marker-info">
            <p>
              苗木标记 <code>{{ order.seedlingCode }}</code> 当前认定管护地点：
              <strong data-testid="detail-care-location">{{ order.actualCarePlot ?? '尚未认定' }}</strong>
              ｜实际接收人：<span data-testid="detail-receiver">{{ order.actualReceiver ?? '—' }}</span>
              ｜接手时间：<span data-testid="detail-transfer-at">{{ formatDateTime(order.markerTransferredAt) || '尚未接手' }}</span>
            </p>
            <p class="ho-hint">
              交接包自动关联原移栽号 {{ order.no }} 下已办补水（{{ settledWaterCount }} 笔，共 {{ settledLiters }} 升，只结算一次），
              并汇总两地回执的生效 / 未生效依据，交给实际接收人查验。
            </p>
          </div>
          <div class="ho-actions">
            <button type="button" class="btn primary" data-testid="detail-marker-takeover" :disabled="!effectiveReceipt" @click="onTakeover">
              {{ order.status === '已交接' ? '重新同步苗木标记接手记录' : '从苗木标记用生效的接栽回执接手' }}
            </button>
            <button type="button" class="btn" data-testid="detail-package-open" @click="packageOpen = true">接收人查验交接包</button>
            <RouterLink class="btn" to="/seedling" data-testid="detail-goto-seedling">前往苗木标记页核对</RouterLink>
          </div>
        </div>
      </section>

      <EventTimeline :events="order.events" />
    </template>

    <div v-else class="ho-not-found" data-testid="ho-detail-missing">
      <h2>没有找到该移栽号的交接单</h2>
      <p>移栽号「{{ no }}」可能尚未登记或浏览器存储已清空。</p>
      <RouterLink class="btn primary" to="/handover">返回移栽交接列表</RouterLink>
    </div>

    <PackageModal :order="order ?? null" :open="packageOpen" @close="packageOpen = false" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import NoticeBar from './components/NoticeBar.vue'
import EventTimeline from './components/EventTimeline.vue'
import WaterTaskCard from './components/WaterTaskCard.vue'
import ReceiptPanel from './components/ReceiptPanel.vue'
import PackageModal from './components/PackageModal.vue'
import { handoverState } from '@/handover/store'
import {
  liftSeedling,
  preAuthorizeWater,
  signTransport,
  issueDirectWater,
  transferMarker,
  setRoleOffline,
} from '@/handover/service'
import { useHandoverAction } from '@/handover/useAction'
import { formatDateTime, nowLocalInput, type HandoverStatus, type RoleKey } from '@/handover/types'

const route = useRoute()
const no = computed(() => String(route.params.no ?? ''))
const order = computed(() => handoverState.orders[no.value])

const { notice, run } = useHandoverAction()
const packageOpen = ref(false)

const liftAt = ref(nowLocalInput())
const liftActor = ref(order.value?.originKeeper ?? '')
const signer = ref(order.value?.courier ?? '')
const signConfirmed = ref(true)
const preauthLiters = ref(2)
const directLiters = ref(2)

const effectiveReceipt = computed(() => order.value?.receipts.find((r) => r.id === order.value?.effectiveReceiptId && r.effective) ?? null)
const conflict = computed(() => {
  const o = order.value
  return !!o && o.receipts.filter((r) => r.verified && !r.effective).length >= 2 && !o.effectiveReceiptId
})
const settledWaterCount = computed(() => order.value?.waters.filter((w) => w.settled).length ?? 0)
const settledLiters = computed(() =>
  (order.value?.waters ?? []).filter((w) => w.settled).reduce((sum, w) => sum + Number(w.actualLiters ?? w.liters ?? 0), 0),
)

const stages = computed(() => {
  const o = order.value
  if (!o) return []
  const receipt = o.receipts.find((r) => r.id === o.effectiveReceiptId)
  return [
    { key: 'registered', index: 1, title: '同号登记 A1保育员+随车夜班', at: o.createdAt, actor: o.originKeeper, done: true },
    { key: 'lift', index: 2, title: 'A1 起苗办理（实测时间）', at: o.liftedAt, actor: o.liftedBy ?? '', done: !!o.liftedAt },
    { key: 'transport', index: 3, title: '随车夜班当面签收运输', at: o.transportSignedAt, actor: o.transportSignedBy ?? '', done: !!o.transportSignedAt },
    { key: 'receipt', index: 4, title: `两地回执核验认定（${receipt ? `${receipt.site}${receipt.kind}生效` : '待依据'}）`, at: receipt?.verifiedAt ?? null, actor: receipt?.reporter ?? '', done: !!o.effectiveReceiptId },
    { key: 'marker', index: 5, title: '苗木标记凭生效回执接手', at: o.markerTransferredAt, actor: o.actualReceiver ?? '', done: !!o.markerTransferredAt },
  ]
})

function statusClass(status: HandoverStatus): string {
  if (status === '已交接') return 'ho-badge--ok'
  if (status === '在途') return 'ho-badge--info'
  if (status === '待认定' || status === '待交接') return 'ho-badge--warn'
  return 'ho-badge--muted'
}

function onLift() {
  if (!order.value) return
  void run(() => liftSeedling(order.value!.no, { at: liftAt.value, actor: liftActor.value || undefined }))
}

function onSign() {
  const current = order.value
  if (!current) return
  void run(() => signTransport(current.no, { signer: signer.value || current.courier, confirmed: signConfirmed.value }))
}

function onPreauth() {
  const current = order.value
  if (!current) return
  void run(() => preAuthorizeWater(current.no, { liters: Number(preauthLiters.value) }))
}

function onDirect() {
  const current = order.value
  if (!current) return
  void run(() => issueDirectWater(current.no, { liters: Number(directLiters.value) }))
}

function onTakeover() {
  const current = order.value
  if (!current) return
  void run(() => transferMarker(current.no))
}

function toggleOffline(role: RoleKey) {
  const current = order.value
  if (!current) return
  void run(() => setRoleOffline(current.no, role, !current.offline[role]))
}
</script>
