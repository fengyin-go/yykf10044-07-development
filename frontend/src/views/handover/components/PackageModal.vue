<template>
  <div v-if="open && order" class="modal-backdrop ho-package-backdrop" data-testid="package-modal" @click.self="$emit('close')">
    <div class="modal ho-package-modal" role="dialog" aria-modal="true" aria-label="交接包查验">
      <header class="ho-modal-head">
        <div>
          <h3>苗木标记交接包 · 交实际接收人查验</h3>
          <p class="ho-card-sub">原移栽号 <code data-testid="package-no">{{ order.no }}</code>｜苗木 <code>{{ order.seedlingCode }}</code></p>
        </div>
        <button type="button" class="btn ghost" data-testid="package-close" @click="$emit('close')">关闭</button>
      </header>

      <div class="ho-package-body">
        <section class="ho-package-section">
          <h4>一、起苗与运输（按原号核对）</h4>
          <dl class="ho-meta-grid">
            <div><dt>起苗地</dt><dd>{{ order.originPlot }}</dd></div>
            <div><dt>送达地</dt><dd>{{ order.destinationPlot }}</dd></div>
            <div><dt>A1 保育员</dt><dd>{{ order.originKeeper }}</dd></div>
            <div><dt>随车夜班</dt><dd>{{ order.courier }}</dd></div>
            <div><dt>起苗实测时间</dt><dd data-testid="package-lifted-at">{{ formatDateTime(order.liftedAt) || '未办理' }}</dd></div>
            <div><dt>起苗办理人</dt><dd>{{ order.liftedBy || '—' }}</dd></div>
            <div><dt>出车签收运输时间</dt><dd data-testid="package-transport-at">{{ formatDateTime(order.transportSignedAt) || '未签收' }}</dd></div>
            <div><dt>运输签收人 / 运签号</dt><dd>{{ order.transportSignedBy || '—' }} / {{ order.transportReceiptNo || '—' }}</dd></div>
          </dl>
        </section>

        <section class="ho-package-section">
          <h4>二、原移栽号下已办途中补水（只结算一次）</h4>
          <table v-if="order.waters.length" class="data-table ho-package-table" data-testid="package-water-table">
            <thead>
              <tr><th>作业号</th><th>授权方式</th><th>签发人</th><th>批准人</th><th>经手人</th><th>水量</th><th>实测时间</th><th>状态</th></tr>
            </thead>
            <tbody>
              <tr v-for="task in order.waters" :key="task.id" :data-testid="`package-water-row-${task.id}`">
                <td>{{ task.id }}</td>
                <td>{{ task.kind }}</td>
                <td>{{ task.issuer }}</td>
                <td>{{ task.approver }}</td>
                <td>{{ task.handler }}</td>
                <td>{{ task.actualLiters ?? task.liters }} 升</td>
                <td>{{ formatDateTime(task.actualAt) || '—' }}</td>
                <td>{{ task.status }}<span v-if="task.settled">（已结算一次）</span></td>
              </tr>
            </tbody>
          </table>
          <p v-else class="ho-empty-line">该移栽号下尚无补水记录</p>
        </section>

        <section class="ho-package-section">
          <h4>三、两地回执与实际管护地点</h4>
          <ul class="ho-package-receipts">
            <li v-for="receipt in order.receipts" :key="receipt.id" :class="{ 'is-effective': receipt.effective }" :data-testid="`package-receipt-${receipt.kind}`">
              <div class="ho-package-receipt-head">
                <strong>{{ receipt.site }}「{{ receipt.kind }}」回执 {{ receipt.id }}</strong>
                <span class="ho-badge" :class="receipt.effective ? 'ho-badge--ok' : receipt.status === '未生效' ? 'ho-badge--bad' : 'ho-badge--warn'">
                  {{ receipt.status }}
                </span>
              </div>
              <p>提交人 {{ receipt.reporter }}｜离线记录 {{ formatDateTime(receipt.recordedAt) }}</p>
              <p v-if="receipt.evidenceCode">可核验依据：{{ receipt.evidenceType }}「{{ receipt.evidenceCode }}」｜核验 {{ formatDateTime(receipt.verifiedAt) }}</p>
              <p v-if="receipt.invalidReason" class="ho-invalid-text" data-testid="package-invalid-reason">{{ receipt.invalidReason }}</p>
            </li>
          </ul>
          <dl class="ho-meta-grid ho-package-final">
            <div><dt>实际管护地点</dt><dd data-testid="package-care-location">{{ order.actualCarePlot ?? '尚未认定' }}</dd></div>
            <div><dt>实际接收人</dt><dd data-testid="package-receiver">{{ order.actualReceiver ?? '—' }}</dd></div>
            <div><dt>苗木标记接手时间</dt><dd data-testid="package-transfer-at">{{ formatDateTime(order.markerTransferredAt) || '尚未接手' }}</dd></div>
          </dl>
        </section>
      </div>

      <footer class="modal page-actions">
        <button type="button" class="btn primary" data-testid="package-ack" @click="$emit('close')">接收人已查验</button>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatDateTime, type HandoverOrder } from '@/handover/types'

defineProps<{ order: HandoverOrder | null; open?: boolean }>()
defineEmits<{ close: [] }>()
</script>
