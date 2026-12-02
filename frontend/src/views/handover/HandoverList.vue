<template>
  <section class="page ho-list-page" data-module="handover" data-testid="handover-list">
    <header class="page-head">
      <div>
        <h2>两地移栽交接</h2>
        <p class="page-desc">
          移栽不再只有「移出 / 移入」：同一移栽号下办理 <strong>起苗</strong> 与 <strong>接栽</strong>，
          A1 保育员与随车夜班同号登记；两地手机回执核验后认定 N17 究竟归哪里管护。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" data-testid="ho-load-canonical" @click="loadCanonical">载入 N17 标准演练单</button>
        <button class="btn primary" type="button" data-testid="ho-open-create" @click="openCreate">新建移栽交接（起苗登记）</button>
        <button class="btn ghost" type="button" data-testid="ho-reset" @click="onReset">清空交接数据</button>
      </div>
    </header>

    <NoticeBar v-if="notice" :notice="notice" @close="notice = null" />

    <div class="stat-row">
      <article class="stat-card"><span class="stat-label">移栽号总数</span><strong class="stat-value" data-testid="ho-stat-total">{{ orders.length }}</strong></article>
      <article class="stat-card"><span class="stat-label">在途（已出车签收）</span><strong class="stat-value" data-testid="ho-stat-transit">{{ transitCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">待认定 / 待交接</span><strong class="stat-value" data-testid="ho-stat-pending">{{ pendingCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">已完成苗木接手</span><strong class="stat-value" data-testid="ho-stat-done">{{ doneCount }}</strong></article>
    </div>

    <div class="ho-guide" data-testid="ho-guide">
      <h3>田间接续演练脚本（N17：A1 起苗 → A3）</h3>
      <ol>
        <li>新建交接单：苗木编号 <code>N17</code>、起苗样地 <code>A1</code>、送达样地 <code>A3</code>，登记 <code>A1保育员</code> 与 <code>随车夜班</code> 到<strong>同一移栽号</strong>。</li>
        <li>A1 办理<strong>起苗</strong>（保留起苗实测时间）；交车前可把本次 2 升途中补水<strong>预授权</strong>给夜班。</li>
        <li>出车时<strong>随车夜班当面签收运输</strong>；随后 A1 离线，A3 尚不能签收实地管护。</li>
        <li>夜班到停靠点在<strong>浇水日志领取并实报 2 升</strong>；本地保存成功后退出重开，核对<strong>批准人 / 经手人 / 实测时间 / 原移栽号</strong>。</li>
        <li>在 A1、A3 两个手机页面分别提交<strong>拟返栽</strong>与<strong>拟接栽</strong>回执（可离线保存）；A3 提交可核验接收依据并核验。</li>
        <li>在<strong>苗木标记</strong>页凭生效的 A3 接栽回执接手，查验交接包：起苗实测时间、补水只结算一次、实际管护地点 A3、A1 另一路未生效依据。</li>
      </ol>
      <div class="ho-guide-links">
        <RouterLink class="btn" :to="`/m/a1/${canonicalNo}`" data-testid="guide-link-a1">打开 A1 保育员手机页</RouterLink>
        <RouterLink class="btn" :to="`/m/courier/${canonicalNo}`" data-testid="guide-link-courier">打开随车夜班手机页</RouterLink>
        <RouterLink class="btn primary" :to="`/m/a3/${canonicalNo}`" data-testid="guide-link-a3">打开 A3 接收方手机页</RouterLink>
      </div>
    </div>

    <div class="table-scroll">
      <table class="data-table">
        <thead>
          <tr>
            <th>移栽号</th><th>苗木</th><th>路线</th><th>A1 保育员</th><th>随车夜班</th>
            <th>交接状态</th><th>实际管护地点</th><th>回执</th><th>办理入口</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in orders" :key="order.no" :data-testid="`ho-row-${order.no}`" :data-status="order.status">
            <td><RouterLink :to="`/handover/${encodeURIComponent(order.no)}`" class="ho-no-link" data-testid="ho-link-detail">{{ order.no }}</RouterLink></td>
            <td>{{ order.seedlingCode }}<span v-if="order.seedlingName" class="ho-sub-text">（{{ order.seedlingName }}）</span></td>
            <td>{{ order.originPlot }} → {{ order.destinationPlot }}</td>
            <td>{{ order.originKeeper }}</td>
            <td>{{ order.courier }}</td>
            <td><span class="ho-badge" :class="statusClass(order.status)" data-testid="ho-row-status">{{ order.status }}</span></td>
            <td data-testid="ho-row-care">{{ order.actualCarePlot ?? '尚未认定' }}</td>
            <td>
              <span v-for="r in order.receipts" :key="r.id" class="ho-receipt-chip" :class="r.effective ? 'is-effective' : r.status === '未生效' ? 'is-invalid' : ''">
                {{ r.site }}{{ r.kind }}·{{ r.status }}
              </span>
              <span v-if="!order.receipts.length" class="ho-sub-text">—</span>
            </td>
            <td class="row-actions ho-entry-links">
              <RouterLink class="link" :to="`/handover/${encodeURIComponent(order.no)}`" :data-testid="`ho-open-detail-${order.no}`">办理台</RouterLink>
              <RouterLink class="link" :to="`/m/a1/${encodeURIComponent(order.no)}`" :data-testid="`ho-phone-a1-${order.no}`">A1手机</RouterLink>
              <RouterLink class="link" :to="`/m/courier/${encodeURIComponent(order.no)}`" :data-testid="`ho-phone-courier-${order.no}`">夜班手机</RouterLink>
              <RouterLink class="link" :to="`/m/a3/${encodeURIComponent(order.no)}`" :data-testid="`ho-phone-a3-${order.no}`">A3手机</RouterLink>
            </td>
          </tr>
          <tr v-if="!orders.length">
            <td colspan="9" class="empty-state">还没有两地交接单，点击「新建移栽交接」登记 N17 同一移栽号</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showCreate" class="modal-backdrop" data-testid="ho-create-modal">
      <form class="modal ho-create-modal" @submit.prevent="submitCreate">
        <h3>新建两地移栽交接（起苗登记）</h3>
        <p class="ho-hint">出发前把 A1 保育员和随车夜班登记在同一移栽号；带 <em>*</em> 为必填。</p>
        <div class="ho-form-grid">
          <label class="create-field"><span>移栽号 *</span>
            <input v-model="form.no" data-testid="ho-create-no" placeholder="如 YZ-N17-A1-A3" required />
          </label>
          <label class="create-field"><span>苗木编号 *</span>
            <input v-model="form.seedlingCode" data-testid="ho-create-seedling" placeholder="如 N17" required />
          </label>
          <label class="create-field"><span>苗木名称</span>
            <input v-model="form.seedlingName" data-testid="ho-create-seedling-name" placeholder="如 N17 移栽苗木" />
          </label>
          <label class="create-field"><span>起苗样地（移出）*</span>
            <input v-model="form.originPlot" data-testid="ho-create-origin" placeholder="如 A1" required />
          </label>
          <label class="create-field"><span>送达样地（移入）*</span>
            <input v-model="form.destinationPlot" data-testid="ho-create-dest" placeholder="如 A3" required />
          </label>
          <label class="create-field"><span>A1 保育员 *</span>
            <input v-model="form.originKeeper" data-testid="ho-create-keeper" placeholder="如 A1保育员" required />
          </label>
          <label class="create-field"><span>随车夜班 *</span>
            <input v-model="form.courier" data-testid="ho-create-courier" placeholder="如 随车夜班" required />
          </label>
          <label class="create-field"><span>移栽原因</span>
            <input v-model="form.reason" data-testid="ho-create-reason" placeholder="如 N17 从 A1 起苗送 A3" />
          </label>
        </div>
        <NoticeBar v-if="formError" :notice="{ tone: 'error', text: formError }" @close="formError = ''" />
        <div class="page-actions">
          <button class="btn" type="button" data-testid="ho-create-cancel" @click="showCreate = false">取消</button>
          <button class="btn primary" type="submit" data-testid="ho-create-submit">登记同一移栽号</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import NoticeBar from './components/NoticeBar.vue'
import { listOrders } from '@/handover/store'
import { createOrder, loadCanonicalScenario, resetHandover } from '@/handover/service'
import { useHandoverAction } from '@/handover/useAction'
import { shortId, type HandoverStatus } from '@/handover/types'

const router = useRouter()
const { notice, run } = useHandoverAction()

const orders = computed(() => listOrders())
const canonicalNo = 'YZ-N17-A1-A3'

const transitCount = computed(() => orders.value.filter((o) => o.status === '在途').length)
const pendingCount = computed(() => orders.value.filter((o) => o.status === '待认定' || o.status === '待交接').length)
const doneCount = computed(() => orders.value.filter((o) => o.status === '已交接').length)

const showCreate = ref(false)
const formError = ref('')
const form = ref({
  no: '',
  seedlingCode: 'N17',
  seedlingName: '',
  originPlot: 'A1',
  destinationPlot: 'A3',
  originKeeper: 'A1保育员',
  courier: '随车夜班',
  reason: 'N17 从 A1 起苗送 A3',
})

function defaultNo(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `YZ-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${shortId('').slice(-4)}`
}

function openCreate() {
  form.value = {
    no: defaultNo(),
    seedlingCode: 'N17',
    seedlingName: '',
    originPlot: 'A1',
    destinationPlot: 'A3',
    originKeeper: 'A1保育员',
    courier: '随车夜班',
    reason: 'N17 从 A1 起苗送 A3',
  }
  formError.value = ''
  showCreate.value = true
}

function submitCreate() {
  formError.value = ''
  try {
    const order = createOrder({ ...form.value })
    showCreate.value = false
    void router.push({ name: 'handover-detail', params: { no: order.no } })
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '登记失败'
  }
}

async function loadCanonical() {
  const ok = await run(() => {
    const order = loadCanonicalScenario()
    return { ok: true, message: `标准演练单 ${order.no}（N17：A1→A3，A1保育员 / 随车夜班同号）已就绪` }
  })
  if (ok) void router.push({ name: 'handover-detail', params: { no: canonicalNo } })
}

function onReset() {
  if (typeof window !== 'undefined' && !window.confirm('确定清空全部两地交接演练数据与投影记录？示例模块数据保留。')) return
  void run(() => resetHandover())
}

function statusClass(status: HandoverStatus): string {
  if (status === '已交接') return 'ho-badge--ok'
  if (status === '在途') return 'ho-badge--info'
  if (status === '待认定' || status === '待交接') return 'ho-badge--warn'
  return 'ho-badge--muted'
}
</script>
