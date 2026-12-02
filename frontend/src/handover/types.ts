/**
 * 两地移栽交接领域模型：
 * 同一移栽号下登记 A1 保育员与随车夜班，串联「起苗 → 出车签收运输 → 在途补水 →
 * 两地回执（A3 接栽 / A1 返栽）→ 可核验依据认定唯一实际地点 → 苗木标记接手」。
 */

export type RoleKey = 'a1' | 'courier' | 'a3'

/** 交接单状态：待起苗 → 已起苗 → 在途 → 待认定/待交接 → 已交接 */
export type HandoverStatus =
  | '待起苗'
  | '已起苗'
  | '在途'
  | '待认定'
  | '待交接'
  | '已交接'

export type ReceiptKind = '接栽' | '返栽'

/** 回执状态：手机离线记录的拟回执 → 依据核验通过 → 生效 / 未生效 */
export type ReceiptStatus = '已离线记录' | '核验通过' | '已生效' | '未生效'

export type WaterAuthKind = '夜班直接签发' | 'A1预授权'

export type WaterStatus = '已签发' | '已领取' | '已实报结算'

export interface HandoverEvent {
  at: string
  actor: string
  action: string
  detail: string
}

/** 一趟在途期间唯一的一次途中补水（授权 + 领取 + 实报）。 */
export interface WaterTask {
  id: string
  handoverNo: string
  seedlingCode: string
  scope: '途中补水'
  /** 授权水量（升），本趟限定一次 */
  liters: number
  kind: WaterAuthKind
  /** 签发人 */
  issuer: string
  /** 批准人：A1 预授权时为 A1 保育员；夜班直接签发时为夜班本人 */
  approver: string
  /** 实际经手人（停靠点领水、实报的人，通常为随车夜班） */
  handler: string
  status: WaterStatus
  issuedAt: string
  claimAt: string | null
  /** 浇水实测时间 */
  actualAt: string | null
  actualLiters: number | null
  /** 投影到浇水日志 entries.water 的行 id */
  waterRowId: number | null
  /** 原补水只结算一次 */
  settled: boolean
  note: string
}

/** 一地手机上的接栽/返栽回执。 */
export interface HandoverReceipt {
  id: string
  handoverNo: string
  kind: ReceiptKind
  /** 回执地点：A3（接栽）或 A1（返栽） */
  site: string
  reporter: string
  /** 手机离线保存时间 */
  recordedAt: string
  evidenceType: string
  /** 可核验接收依据（凭证编号/核验码/实测编号等） */
  evidenceCode: string
  evidenceNote: string
  evidenceAt: string | null
  verified: boolean
  verifiedAt: string | null
  verifyMessage: string
  status: ReceiptStatus
  effective: boolean
  invalidReason: string
}

export interface HandoverOrder {
  no: string
  seedlingCode: string
  seedlingName: string
  originPlot: string
  destinationPlot: string
  reason: string
  /** A1 保育员 */
  originKeeper: string
  /** 随车夜班 */
  courier: string
  createdAt: string
  status: HandoverStatus
  /** 起苗实测时间 */
  liftedAt: string | null
  liftedBy: string | null
  /** 出车时随车夜班当面签收运输的时间（原运输记录锚点） */
  transportSignedAt: string | null
  transportSignedBy: string | null
  transportReceiptNo: string | null
  waters: WaterTask[]
  receipts: HandoverReceipt[]
  effectiveReceiptId: string | null
  actualCarePlot: string | null
  actualReceiver: string | null
  markerTransferredAt: string | null
  /** 各手机端的离线模拟开关（离线不影响本机保存） */
  offline: Record<RoleKey, boolean>
  events: HandoverEvent[]
}

export interface HandoverState {
  version: 1
  orders: Record<string, HandoverOrder>
}

export interface ActionOutcome {
  ok: boolean
  message: string
}

export class HandoverError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HandoverError'
  }
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  a1: 'A1 保育员手机',
  courier: '随车夜班手机',
  a3: 'A3 接收方手机',
}

export const RECEIPT_KIND_SITE: Record<ReceiptKind, 'origin' | 'destination'> = {
  接栽: 'destination',
  返栽: 'origin',
}

/** 把 Date 格式化为本地 `YYYY-MM-DD HH:mm:ss`，用于界面与持久化展示。 */
export function formatDateTime(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** datetime-local 输入值（`YYYY-MM-DDTHH:mm`）转 ISO；空值取当前时间。 */
export function inputToIso(value: string | undefined | null): string {
  if (!value) return new Date().toISOString()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

/** 给 datetime-local 输入框的当前本地时间值。 */
export function nowLocalInput(): string {
  const date = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function shortId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${rand}`
}
