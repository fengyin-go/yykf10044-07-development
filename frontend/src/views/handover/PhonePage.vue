<template>
  <section class="page ho-phone-page" data-testid="phone-page">
    <!-- 角色选择入口 -->
    <div v-if="!role" class="ho-role-picker" data-testid="phone-role-picker">
      <h2>田间手机端</h2>
      <p class="page-desc">同一移栽号在三部手机上接续办理：A1 保育员、随车夜班、A3 接收方。数据保存在本机浏览器，离线也能登记。</p>
      <div class="ho-role-entry-grid">
        <RouterLink class="ho-role-entry ho-role-entry--a1" to="/m/a1" data-testid="phone-entry-a1">
          <strong>A1 保育员手机</strong><span>起苗实测 · 交车前预授权补水 · 拟返栽回执</span>
        </RouterLink>
        <RouterLink class="ho-role-entry ho-role-entry--courier" to="/m/courier" data-testid="phone-entry-courier">
          <strong>随车夜班手机</strong><span>当面签收运输 · 签发途中补水 · 领取实报 2 升</span>
        </RouterLink>
        <RouterLink class="ho-role-entry ho-role-entry--a3" to="/m/a3" data-testid="phone-entry-a3">
          <strong>A3 接收方手机</strong><span>拟接栽回执 · 提交可核验依据 · 查验交接包</span>
        </RouterLink>
      </div>
      <div class="ho-order-picker">
        <h3>选择移栽号进入对应手机</h3>
        <table class="data-table">
          <thead><tr><th>移栽号</th><th>苗木</th><th>路线</th><th>状态</th><th>进入</th></tr></thead>
          <tbody>
            <tr v-for="o in orders" :key="o.no">
              <td>{{ o.no }}</td><td>{{ o.seedlingCode }}</td><td>{{ o.originPlot }}→{{ o.destinationPlot }}</td><td>{{ o.status }}</td>
              <td class="row-actions">
                <RouterLink class="link" :to="`/m/a1/${encodeURIComponent(o.no)}`">A1</RouterLink>
                <RouterLink class="link" :to="`/m/courier/${encodeURIComponent(o.no)}`">夜班</RouterLink>
                <RouterLink class="link" :to="`/m/a3/${encodeURIComponent(o.no)}`">A3</RouterLink>
              </td>
            </tr>
            <tr v-if="!orders.length"><td colspan="5" class="empty-state">暂无交接单，请先在 <RouterLink to="/handover">移栽交接</RouterLink> 登记</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 有角色但未指定移栽号 -->
    <div v-else-if="!order" class="ho-order-picker" data-testid="phone-order-picker">
      <h2>{{ roleLabel }}：选择本趟移栽号</h2>
      <p class="page-desc">
        <RouterLink :to="`/m`">返回角色选择</RouterLink>｜
        <RouterLink to="/handover">新建移栽交接</RouterLink>
      </p>
      <div class="ho-picker-buttons">
        <RouterLink
          v-for="o in orders"
          :key="o.no"
          class="btn"
          :to="`/m/${role}/${encodeURIComponent(o.no)}`"
          :data-testid="`phone-pick-${role}-${o.no}`"
        >
          {{ o.no }} · {{ o.seedlingCode }}（{{ o.originPlot }}→{{ o.destinationPlot }}）
        </RouterLink>
        <p v-if="!orders.length" class="empty-state">暂无交接单</p>
      </div>
    </div>

    <!-- 手机办理界面 -->
    <div v-else class="phone-frame" :data-role="role" :data-testid="`phone-${role}`">
      <header class="phone-statusbar">
        <span class="phone-time">{{ phoneClock }}</span>
        <span class="phone-title">{{ roleLabel }}</span>
        <button
          type="button"
          class="phone-conn"
          :class="{ 'is-offline': order.offline[role] }"
          :data-testid="`conn-toggle-${role}`"
          @click="toggleOffline"
        >
          {{ order.offline[role] ? '● 离线模式' : '● 本机在线' }}
        </button>
      </header>

      <div class="phone-body">
        <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

        <div class="phone-order-head">
          <div>
            <span class="ho-badge" :class="statusClass(order.status)">{{ order.status }}</span>
            <h3 data-testid="phone-order-no">{{ order.no }}</h3>
            <p>{{ order.seedlingCode }}：{{ order.originPlot }} 起苗 → {{ order.destinationPlot }} 送达</p>
            <p class="phone-people">A1保育员 {{ order.originKeeper }} ｜ 随车夜班 {{ order.courier }}</p>
          </div>
          <RouterLink class="link" :to="`/handover/${encodeURIComponent(order.no)}`" data-testid="phone-open-detail">打开完整办理台</RouterLink>
        </div>

        <!-- A1 手机 -->
        <template v-if="role === 'a1'">
          <section class="phone-card" data-testid="phone-a1-lift-card">
            <h4>起苗办理</h4>
            <label class="ho-field"><span>起苗实测时间</span><input v-model="liftAt" type="datetime-local" data-testid="phone-lift-time" /></label>
            <label class="ho-field"><span>办理人</span><input v-model="liftActor" type="text" data-testid="phone-lift-actor" /></label>
            <button type="button" class="btn primary ho-block-btn" data-testid="phone-lift" :disabled="!!order.liftedAt" @click="onLift">
              {{ order.liftedAt ? `起苗实测时间已留存：${formatDateTime(order.liftedAt)}` : '办理起苗并保存实测时间' }}
            </button>
          </section>

          <section class="phone-card" data-testid="phone-a1-preauth-card">
            <h4>交车前预授权途中补水</h4>
            <label class="ho-field"><span>本次补水升数（仅这一趟一次）</span><input v-model.number="preauthLiters" type="number" min="0.1" step="0.1" data-testid="phone-preauth-amount" /></label>
            <button type="button" class="btn ho-block-btn" data-testid="phone-preauth" :disabled="order.waters.length > 0 || !!order.transportSignedAt" @click="onPreauth">
              预授权给随车夜班（批准人记为 A1 保育员）
            </button>
            <p class="ho-hint">出车签收后 A1 即离线，不能再授权；授权不能用于拟接栽的落地作业。</p>
          </section>

          <ReceiptPanel :order="order" kind="返栽" />

          <section v-if="order.waters.length" class="phone-card" data-testid="phone-a1-water-trace">
            <h4>运输期间补水：批准人与经手人追溯</h4>
            <div v-for="task in order.waters" :key="task.id" class="phone-water-trace" :data-testid="`phone-water-trace-${task.id}`">
              <dl class="ho-meta-grid">
                <div><dt>原移栽号</dt><dd>{{ task.handoverNo }}</dd></div>
                <div><dt>授权方式</dt><dd>{{ task.kind }}</dd></div>
                <div><dt>签发人</dt><dd data-testid="phone-water-issuer">{{ task.issuer }}</dd></div>
                <div><dt>批准人</dt><dd data-testid="phone-water-approver">{{ task.approver }}</dd></div>
                <div><dt>实际经手人</dt><dd data-testid="phone-water-handler">{{ task.handler }}</dd></div>
                <div><dt>实浇 / 授权</dt><dd>{{ task.actualLiters ?? task.liters }} / {{ task.liters }} 升</dd></div>
                <div><dt>实测时间</dt><dd>{{ formatDateTime(task.actualAt) || '尚未实报' }}</dd></div>
                <div><dt>状态</dt><dd>{{ task.status }}<span v-if="task.settled">（只结算一次）</span></dd></div>
              </dl>
            </div>
          </section>
        </template>

        <!-- 夜班手机 -->
        <template v-else-if="role === 'courier'">
          <section class="phone-card" data-testid="phone-courier-sign-card">
            <h4>出车签收运输</h4>
            <label class="ho-check"><input v-model="signConfirmed" type="checkbox" data-testid="phone-sign-confirm" /><span>当面核对 {{ order.seedlingCode }} 与移栽号一致</span></label>
            <label class="ho-field"><span>签收人</span><input v-model="signer" type="text" data-testid="phone-signer" /></label>
            <button type="button" class="btn primary ho-block-btn" data-testid="phone-sign" :disabled="!!order.transportSignedAt" @click="onSign">
              {{ order.transportSignedAt ? `已于 ${formatDateTime(order.transportSignedAt)} 当面签收` : '当面签收运输' }}
            </button>
          </section>

          <section class="phone-card" data-testid="phone-courier-issue-card">
            <h4>在途补水作业签发</h4>
            <label class="ho-field"><span>补水升数（限于途中补水）</span><input v-model.number="directLiters" type="number" min="0.1" step="0.1" data-testid="phone-direct-amount" /></label>
            <button type="button" class="btn ho-block-btn" data-testid="phone-direct" :disabled="order.waters.length > 0 || !order.transportSignedAt" @click="onDirect">
              夜班直接签发途中补水（签发人=夜班）
            </button>
          </section>

          <WaterTaskCard v-for="task in order.waters" :key="task.id" :order="order" :task="task" />
          <div v-if="!order.waters.length" class="ho-empty-panel">暂无补水任务：等待 A1 预授权或由本机直接签发。</div>
        </template>

        <!-- A3 手机 -->
        <template v-else>
          <ReceiptPanel :order="order" kind="接栽" />
          <section class="phone-card" data-testid="phone-a3-takeover-card">
            <h4>苗木标记实际管护交接</h4>
            <p class="ho-hint">生效接栽回执会关联原移栽号下已办补水；随后在「苗木标记」页凭回执接手并交接收人查验。</p>
            <button type="button" class="btn primary ho-block-btn" data-testid="phone-takeover" :disabled="!effectiveReceipt" @click="onTakeover">
              凭生效接栽回执办理苗木标记接手
            </button>
            <RouterLink class="btn ho-block-btn" to="/seedling" data-testid="phone-goto-seedling">前往苗木标记页核对</RouterLink>
            <button type="button" class="btn ho-block-btn" data-testid="phone-package-open" @click="packageOpen = true">查验交接包（起苗时间/补水/两地回执）</button>
          </section>
        </template>

        <nav class="phone-role-switch" data-testid="phone-role-switch">
          <RouterLink :to="`/m/a1/${encodeURIComponent(order.no)}`" :class="{ active: role === 'a1' }" data-testid="switch-a1">A1 保育员</RouterLink>
          <RouterLink :to="`/m/courier/${encodeURIComponent(order.no)}`" :class="{ active: role === 'courier' }" data-testid="switch-courier">随车夜班</RouterLink>
          <RouterLink :to="`/m/a3/${encodeURIComponent(order.no)}`" :class="{ active: role === 'a3' }" data-testid="switch-a3">A3 接收方</RouterLink>
        </nav>
      </div>
    </div>

    <PackageModal :order="order ?? null" :open="packageOpen" @close="packageOpen = false" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

import NoticeBar from './components/NoticeBar.vue'
import ReceiptPanel from './components/ReceiptPanel.vue'
import WaterTaskCard from './components/WaterTaskCard.vue'
import PackageModal from './components/PackageModal.vue'
import { handoverState, listOrders } from '@/handover/store'
import {
  liftSeedling,
  preAuthorizeWater,
  signTransport,
  issueDirectWater,
  transferMarker,
  setRoleOffline,
} from '@/handover/service'
import { useHandoverAction } from '@/handover/useAction'
import { formatDateTime, nowLocalInput, ROLE_LABELS, type HandoverStatus, type RoleKey } from '@/handover/types'

const route = useRoute()
const { notice, run } = useHandoverAction()
const packageOpen = ref(false)
const phoneClock = ref('')

const role = computed<RoleKey | null>(() => {
  const value = String(route.params.role ?? '')
  return value === 'a1' || value === 'courier' || value === 'a3' ? value : null
})
const roleLabel = computed(() => (role.value ? ROLE_LABELS[role.value] : '田间手机端'))
const noParam = computed(() => String(route.params.no ?? ''))
const order = computed(() => (noParam.value ? handoverState.orders[noParam.value] : undefined))
const orders = computed(() => listOrders())
const effectiveReceipt = computed(() => order.value?.receipts.find((r) => r.id === order.value?.effectiveReceiptId && r.effective) ?? null)

const liftAt = ref(nowLocalInput())
const liftActor = ref(order.value?.originKeeper ?? '')
const signer = ref(order.value?.courier ?? '')
const signConfirmed = ref(true)
const preauthLiters = ref(2)
const directLiters = ref(2)

onMounted(() => {
  const tick = () => {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    phoneClock.value = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  tick()
  window.setInterval(tick, 30000)
})

function statusClass(status: HandoverStatus): string {
  if (status === '已交接') return 'ho-badge--ok'
  if (status === '在途') return 'ho-badge--info'
  if (status === '待认定' || status === '待交接') return 'ho-badge--warn'
  return 'ho-badge--muted'
}

function onLift() {
  const current = order.value
  if (!current) return
  void run(() => liftSeedling(current.no, { at: liftAt.value, actor: liftActor.value || undefined }))
}
function onPreauth() {
  const current = order.value
  if (!current) return
  void run(() => preAuthorizeWater(current.no, { liters: Number(preauthLiters.value) }))
}
function onSign() {
  const current = order.value
  if (!current) return
  void run(() => signTransport(current.no, { signer: signer.value || current.courier, confirmed: signConfirmed.value }))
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
function toggleOffline() {
  const current = order.value
  const r = role.value
  if (!current || !r) return
  void run(() => setRoleOffline(current.no, r, !current.offline[r]))
}
</script>
