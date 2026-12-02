import { reactive } from 'vue'

import type { HandoverState, HandoverOrder, HandoverReceipt, HandoverStatus, WaterTask } from './types'

/**
 * 交接域持久化采用「实体键」而不是单一聚合键：
 *  - nursery-marker:ho:order:<移栽号>   订单基线/生命周期/事件
 *  - nursery-marker:ho:receipt:<回执号>  一地回执（A1 返栽 / A3 接栽各自独立）
 *  - nursery-marker:ho:water:<补水号>    一趟一次的途中补水
 *
 * 这样两部手机在同一浏览器的两个页面里同时提交不同回执时，写的是不同的键，
 * 不会因为整单读-改-写而互相覆盖；读取时按订单号装配并做唯一认定对账。
 * 业务投影仍写入 README 约定的 nursery-marker:entries。
 */
const ORDER_PREFIX = 'nursery-marker:ho:order:'
const RECEIPT_PREFIX = 'nursery-marker:ho:receipt:'
const WATER_PREFIX = 'nursery-marker:ho:water:'
const LEGACY_KEY = 'nursery-marker:handover:v1'

const STATUS_RANK: Record<HandoverStatus, number> = {
  待起苗: 0,
  已起苗: 1,
  在途: 2,
  待认定: 3,
  待交接: 4,
  已交接: 5,
}

type OrderBase = Omit<HandoverOrder, 'receipts' | 'waters'>

function storage(): Storage | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  return window.localStorage
}

function readJson<T>(key: string): T | null {
  const store = storage()
  if (!store) return null
  const raw = store.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  storage()?.setItem(key, JSON.stringify(value))
}

function removeKey(key: string): void {
  storage()?.removeItem(key)
}

function keysWithPrefix(prefix: string): string[] {
  const store = storage()
  if (!store) return []
  const keys: string[] = []
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i)
    if (key?.startsWith(prefix)) keys.push(key)
  }
  return keys
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function dedupEvents(events: HandoverOrder['events']): HandoverOrder['events'] {
  const seen = new Set<string>()
  return [...events]
    .sort((a, b) => a.at.localeCompare(b.at))
    .filter((event) => {
      const key = `${event.at}|${event.actor}|${event.action}|${event.detail}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/** 合并两个订单基线（并发的生命周期/事件写入）：状态只进不退，时间戳取非空，事件去重。 */
function mergeOrderBase(prev: OrderBase, writer: OrderBase): OrderBase {
  const p = clone(prev)
  const w = clone(writer)
  return {
    ...p,
    ...w,
    liftedAt: w.liftedAt ?? p.liftedAt,
    liftedBy: w.liftedBy ?? p.liftedBy,
    transportSignedAt: w.transportSignedAt ?? p.transportSignedAt,
    transportSignedBy: w.transportSignedBy ?? p.transportSignedBy,
    transportReceiptNo: w.transportReceiptNo ?? p.transportReceiptNo,
    markerTransferredAt: w.markerTransferredAt ?? p.markerTransferredAt,
    status: STATUS_RANK[w.status] >= STATUS_RANK[p.status] ? w.status : p.status,
    offline: { ...(p.offline ?? { a1: false, courier: false, a3: false }), ...(w.offline ?? {}) },
    events: dedupEvents([...(p.events ?? []), ...(w.events ?? [])]),
  }
}

/** 合并后保证「唯一生效回执 → 实际地点指针」一致；与 service 的认定规则幂等。 */
export function reconcileAdjudication(order: HandoverOrder): boolean {
  let changed = false
  const effective = order.receipts.filter((r) => r.effective)
  if (effective.length === 1) {
    const chosen = effective[0]
    if (order.effectiveReceiptId !== chosen.id || order.actualCarePlot !== chosen.site || order.actualReceiver !== chosen.reporter) changed = true
    order.effectiveReceiptId = chosen.id
    order.actualCarePlot = chosen.site
    order.actualReceiver = chosen.reporter
    if (order.status !== '已交接' && STATUS_RANK[order.status] < STATUS_RANK['待交接']) {
      order.status = '待交接'
      changed = true
    }
    for (const receipt of order.receipts) {
      if (receipt.id === chosen.id) {
        if (receipt.status !== '已生效' || !receipt.effective) changed = true
        receipt.effective = true
        receipt.status = '已生效'
      } else if (!receipt.effective || receipt.status !== '未生效') {
        changed = true
        receipt.effective = false
        receipt.status = '未生效'
        if (!receipt.invalidReason) {
          receipt.invalidReason = `同一移栽号已认定 ${chosen.site}「${chosen.kind}」为唯一实际接收地点；本路（${receipt.site} ${receipt.kind}）保留为未生效依据，不能领取当地作业`
        }
      }
    }
    return changed
  }
  if (effective.length === 0) {
    const verified = order.receipts.filter((r) => r.verified)
    if (verified.length === 1 && order.status !== '已交接') {
      const chosen = verified[0]
      chosen.effective = true
      chosen.status = '已生效'
      order.effectiveReceiptId = chosen.id
      order.actualCarePlot = chosen.site
      order.actualReceiver = chosen.reporter
      order.status = '待交接'
      changed = true
      for (const receipt of order.receipts) {
        if (receipt.id !== chosen.id && !receipt.effective) {
          receipt.status = '未生效'
          receipt.invalidReason = receipt.verified
            ? `同一移栽号已认定 ${chosen.site}「${chosen.kind}」为唯一实际接收地点，本路保留为未生效依据`
            : `该路${receipt.kind}回执仅在手机离线记录、未提交可核验接收依据，保留为未生效回执，不能领取 ${receipt.site} 当地作业`
        }
      }
    }
  }
  return changed
}

function assembleState(): HandoverState {
  const state: HandoverState = { version: 1, orders: {} }
  const receiptsByOrder = new Map<string, HandoverReceipt[]>()
  for (const key of keysWithPrefix(RECEIPT_PREFIX)) {
    const receipt = readJson<HandoverReceipt>(key)
    if (receipt?.handoverNo) {
      const list = receiptsByOrder.get(receipt.handoverNo) ?? []
      list.push(receipt)
      receiptsByOrder.set(receipt.handoverNo, list)
    }
  }
  const watersByOrder = new Map<string, WaterTask[]>()
  for (const key of keysWithPrefix(WATER_PREFIX)) {
    const task = readJson<WaterTask>(key)
    if (task?.handoverNo) {
      const list = watersByOrder.get(task.handoverNo) ?? []
      list.push(task)
      watersByOrder.set(task.handoverNo, list)
    }
  }
  for (const key of keysWithPrefix(ORDER_PREFIX)) {
    const base = readJson<OrderBase>(key)
    if (!base?.no) continue
    const receipts = (receiptsByOrder.get(base.no) ?? []).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
    const waters = (watersByOrder.get(base.no) ?? []).sort((a, b) => a.issuedAt.localeCompare(b.issuedAt))
    state.orders[base.no] = { ...base, receipts, waters }
  }
  return state
}

/** 旧的单一聚合键迁移到实体键（仅首次升级时执行）。 */
function migrateLegacyIfNeeded(): void {
  const store = storage()
  if (!store) return
  if (keysWithPrefix(ORDER_PREFIX).length > 0) {
    removeKey(LEGACY_KEY)
    return
  }
  const legacy = readJson<HandoverState>(LEGACY_KEY)
  if (!legacy?.orders) return
  for (const order of Object.values(legacy.orders)) {
    const { receipts, waters, ...base } = order
    writeJson(ORDER_PREFIX + order.no, base as OrderBase)
    for (const receipt of receipts ?? []) writeJson(RECEIPT_PREFIX + receipt.id, receipt)
    for (const task of waters ?? []) writeJson(WATER_PREFIX + task.id, task)
  }
  removeKey(LEGACY_KEY)
}

migrateLegacyIfNeeded()

// 单一响应式状态：所有视图共享；启动时由实体键装配。
export const handoverState = reactive<HandoverState>(assembleState())

/** 从实体键重新装配并对账（跨标签页 / 重开页面 / storage 事件）。 */
export function hydrateFromStorage(): void {
  const assembled = assembleState()
  for (const order of Object.values(assembled.orders)) {
    const changed = reconcileAdjudication(order)
    if (changed) {
      writeJson(ORDER_PREFIX + order.no, stripCollections(order))
      for (const receipt of order.receipts) writeJson(RECEIPT_PREFIX + receipt.id, receipt)
    }
  }
  handoverState.orders = assembled.orders
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key) return
    if (event.key.startsWith('nursery-marker:ho:') || event.key === LEGACY_KEY) hydrateFromStorage()
  })
  window.addEventListener('focus', () => hydrateFromStorage())
  window.addEventListener('pageshow', () => hydrateFromStorage())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') hydrateFromStorage()
  })
}

function stripCollections(order: HandoverOrder): OrderBase {
  const { receipts: _receipts, waters: _waters, ...base } = order
  return base
}

/**
 * 保存一笔订单：实体分别 upsert（不同回执/补水键互不覆盖），
 * 订单基线与磁盘上的最新基线合并；随后按全部实体重新装配并做认定对账，
 * 把对账结果（生效/未生效指针）回写，最后刷新响应式状态。
 */
export function saveOrder(order: HandoverOrder): void {
  const baseKey = ORDER_PREFIX + order.no
  const persistedBase = readJson<OrderBase>(baseKey)
  // 1) 订单基线（生命周期时间、状态、事件、离线开关）先与磁盘最新基线合并落盘
  const mergedBase = persistedBase ? mergeOrderBase(persistedBase, stripCollections(order)) : stripCollections(order)
  writeJson(baseKey, mergedBase)

  // 2) 本次涉及的回执 / 补水按实体键 upsert（不同实体互不覆盖）
  for (const receipt of order.receipts) writeJson(RECEIPT_PREFIX + receipt.id, receipt)
  for (const task of order.waters) writeJson(WATER_PREFIX + task.id, task)

  // 3) 以磁盘实体重新装配（可能包含其他页面刚写入的另一路回执），做唯一认定对账并回写
  const assembled = assembleState().orders[order.no]
  if (assembled) {
    reconcileAdjudication(assembled)
    for (const receipt of assembled.receipts) writeJson(RECEIPT_PREFIX + receipt.id, receipt)
    writeJson(baseKey, stripCollections(assembled))
    handoverState.orders[order.no] = assembled
  } else {
    handoverState.orders[order.no] = order
  }
}

export function listOrders(): HandoverOrder[] {
  return Object.values(handoverState.orders).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function getOrder(no: string): HandoverOrder | undefined {
  return handoverState.orders[no]
}

export function requireOrder(no: string): HandoverOrder {
  const order = handoverState.orders[no]
  if (!order) {
    throw new Error(`没有找到移栽号「${no}」的两地交接单，请先在移栽交接中登记`)
  }
  return order
}

export function clearHandoverState(): void {
  for (const key of [...keysWithPrefix(ORDER_PREFIX), ...keysWithPrefix(RECEIPT_PREFIX), ...keysWithPrefix(WATER_PREFIX)]) {
    removeKey(key)
  }
  removeKey(LEGACY_KEY)
  handoverState.orders = {}
}

export function handoverStorageKey(): string {
  return LEGACY_KEY
}
