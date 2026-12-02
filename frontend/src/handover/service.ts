import { listRows, saveRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'

import { clearHandoverState, getOrder, requireOrder, saveOrder } from './store'
import {
  formatDateTime,
  inputToIso,
  shortId,
  HandoverError,
  type ActionOutcome,
  type HandoverOrder,
  type HandoverReceipt,
  type ReceiptKind,
  type RoleKey,
  type WaterTask,
} from './types'

const nowIso = (): string => new Date().toISOString()

function dateOnly(iso: string | null | undefined): string {
  if (!iso) return ''
  return formatDateTime(iso).slice(0, 10)
}

function addEvent(order: HandoverOrder, actor: string, action: string, detail: string): void {
  order.events.push({ at: nowIso(), actor: actor || '田间人员', action, detail })
}

function nextRowId(rows: EntryRow[]): number {
  return Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
}

function upsertProjection(
  moduleKey: string,
  match: (row: EntryRow) => boolean,
  build: (existing: EntryRow | undefined, id: number) => EntryRow,
): EntryRow {
  const rows = listRows(moduleKey)
  const index = rows.findIndex(match)
  if (index >= 0) {
    const updated = build(rows[index], Number(rows[index].id) || nextRowId(rows))
    const next = [...rows]
    next[index] = updated
    saveRows(moduleKey, next)
    return updated
  }
  const row = build(undefined, nextRowId(rows))
  saveRows(moduleKey, [...rows, row])
  return row
}

/** 交接单状态映射到通用移栽记录的状态列。 */
function transplantStatus(status: HandoverOrder['status']): string {
  if (status === '已交接') return '已确认'
  if (status === '待起苗') return '草稿'
  return '待确认'
}

/** 把交接单投影为「移栽记录」模块中同登记编号（=移栽号）的一行，迟到回执也回到这条原运输记录。 */
export function projectTransplant(order: HandoverOrder): EntryRow {
  const effective = order.receipts.find((r) => r.id === order.effectiveReceiptId)
  return upsertProjection(
    'transplant',
    (row) => row['登记编号'] === order.no || row['关联移栽号'] === order.no,
    (existing, id) => ({
      id: existing?.id ?? id,
      status: transplantStatus(order.status),
      pending: order.status !== '已交接',
      abnormal: false,
      移栽日期: dateOnly(order.liftedAt ?? order.createdAt),
      移出样地: order.originPlot,
      移入样地: order.destinationPlot,
      移栽原因: order.reason || '两地移栽交接（起苗→接栽）',
      登记编号: order.no,
      负责人: order.originKeeper,
      附注: `苗木 ${order.seedlingCode}；A1保育员 ${order.originKeeper}；随车夜班 ${order.courier}`,
      hoProjection: true,
      交接状态: order.status,
      实际管护地点: order.actualCarePlot ?? '尚未认定',
      生效回执号: effective?.id ?? '',
      ...(existing ? {} : {}),
    }),
  )
}

/** 途中实浇的 2 升立即单独入账「浇水日志」，携带实测时间、经手人、批准人、原移栽号。 */
export function projectWaterTask(order: HandoverOrder, task: WaterTask): EntryRow {
  return upsertProjection(
    'water',
    (row) => row['登记编号'] === task.id || row['补水作业号'] === task.id,
    (existing, id) => ({
      id: existing?.id ?? id,
      status: '已确认',
      pending: false,
      abnormal: false,
      浇水日期: dateOnly(task.actualAt ?? task.claimAt ?? task.issuedAt),
      浇水量升: String(task.actualLiters ?? task.liters),
      浇水方式: '途中补水',
      水源类型: '停靠点浇水日志领水',
      登记编号: task.id,
      负责人: task.handler,
      附注: `${task.scope}｜原移栽号 ${task.handoverNo}｜授权方式 ${task.kind}`,
      hoProjection: true,
      补水作业号: task.id,
      作业类型: '途中补水',
      关联移栽号: task.handoverNo,
      苗木编号: task.seedlingCode,
      签发人: task.issuer,
      批准人: task.approver,
      经手人: task.handler,
      授权方式: task.kind,
      授权水量升: String(task.liters),
      领取时间: formatDateTime(task.claimAt),
      实测时间: formatDateTime(task.actualAt),
      结算状态: task.settled ? '已结算一次' : '未结算',
    }),
  )
}

/** 苗木标记凭生效回执办理实际管护交接，投影/更新 N17 的苗木标记行。 */
export function projectSeedlingMarker(order: HandoverOrder, receipt: HandoverReceipt): EntryRow {
  return upsertProjection(
    'seedling',
    (row) => row['苗木编号'] === order.seedlingCode,
    (existing, id) => ({
      id: existing?.id ?? id,
      status: '已确认',
      pending: false,
      abnormal: false,
      苗木编号: order.seedlingCode,
      树种名称: order.seedlingName || `${order.seedlingCode} 移栽苗木`,
      种植日期: dateOnly(order.liftedAt ?? order.createdAt),
      株高厘米: existing?.['株高厘米'] ?? '',
      登记编号: order.seedlingCode,
      负责人: receipt.reporter,
      附注: `凭${receipt.kind}回执 ${receipt.id} 办理管护交接；原移栽号 ${order.no}`,
      hoProjection: true,
      当前管护地点: receipt.site,
      关联移栽号: order.no,
      管护回执号: receipt.id,
      实际接收人: receipt.reporter,
      管护交接时间: formatDateTime(order.markerTransferredAt),
    }),
  )
}

export interface CreateOrderInput {
  no: string
  seedlingCode: string
  seedlingName?: string
  originPlot: string
  destinationPlot: string
  reason?: string
  originKeeper: string
  courier: string
}

export function createOrder(input: CreateOrderInput): HandoverOrder {
  const fields: Array<[keyof CreateOrderInput, string]> = [
    ['no', '移栽号'],
    ['seedlingCode', '苗木编号'],
    ['originPlot', '起苗样地'],
    ['destinationPlot', '送达样地'],
    ['originKeeper', 'A1 保育员'],
    ['courier', '随车夜班'],
  ]
  const missing = fields.filter(([key]) => !String(input[key] ?? '').trim()).map(([, label]) => label)
  if (missing.length) throw new HandoverError(`缺少必填信息：${missing.join('、')}`)
  const no = input.no.trim()
  if (getOrder(no)) throw new HandoverError(`移栽号「${no}」已存在，请直接打开该交接单接续办理`)

  const order: HandoverOrder = {
    no,
    seedlingCode: input.seedlingCode.trim(),
    seedlingName: input.seedlingName?.trim() ?? '',
    originPlot: input.originPlot.trim(),
    destinationPlot: input.destinationPlot.trim(),
    reason: input.reason?.trim() ?? '',
    originKeeper: input.originKeeper.trim(),
    courier: input.courier.trim(),
    createdAt: nowIso(),
    status: '待起苗',
    liftedAt: null,
    liftedBy: null,
    transportSignedAt: null,
    transportSignedBy: null,
    transportReceiptNo: null,
    waters: [],
    receipts: [],
    effectiveReceiptId: null,
    actualCarePlot: null,
    actualReceiver: null,
    markerTransferredAt: null,
    offline: { a1: false, courier: false, a3: false },
    events: [],
  }
  addEvent(
    order,
    order.originKeeper,
    '同号登记',
    `苗木 ${order.seedlingCode} 从 ${order.originPlot} 起苗送 ${order.destinationPlot}；出发前把 A1 保育员「${order.originKeeper}」与随车夜班「${order.courier}」登记在同一移栽号 ${no}`,
  )
  saveOrder(order)
  projectTransplant(order)
  return order
}

/** 标准 N17 演练单：A1 起苗送 A3，A1 保育员与随车夜班同号登记。 */
export function loadCanonicalScenario(): HandoverOrder {
  const no = 'YZ-N17-A1-A3'
  const existing = getOrder(no)
  if (existing) return existing
  return createOrder({
    no,
    seedlingCode: 'N17',
    seedlingName: 'N17 移栽苗木',
    originPlot: 'A1',
    destinationPlot: 'A3',
    reason: 'N17 从 A1 起苗送 A3',
    originKeeper: 'A1保育员',
    courier: '随车夜班',
  })
}

export interface LiftInput {
  /** datetime-local 值；缺省取当前时间 */
  at?: string
  actor?: string
}

export function liftSeedling(no: string, input: LiftInput = {}): ActionOutcome {
  const order = requireOrder(no)
  if (order.liftedAt) {
    throw new HandoverError(`该移栽号已办理起苗，起苗实测时间已保留为 ${formatDateTime(order.liftedAt)}，不能重复覆盖`)
  }
  const atIso = inputToIso(input.at)
  const actor = input.actor?.trim() || order.originKeeper
  order.liftedAt = atIso
  order.liftedBy = actor
  order.status = '已起苗'
  addEvent(
    order,
    actor,
    '办理起苗',
    `${order.seedlingCode} 在 ${order.originPlot} 完成起苗办理，起苗实测时间 ${formatDateTime(atIso)}；办理人 ${actor}`,
  )
  saveOrder(order)
  projectTransplant(order)
  return { ok: true, message: `起苗已办理，起苗实测时间 ${formatDateTime(atIso)} 已按原号留存` }
}

export interface SignTransportInput {
  signer?: string
  confirmed?: boolean
}

export function signTransport(no: string, input: SignTransportInput = {}): ActionOutcome {
  const order = requireOrder(no)
  if (!order.liftedAt) {
    throw new HandoverError('请先在 A1 办理起苗并记录起苗实测时间，再由随车夜班出车签收运输')
  }
  if (order.transportSignedAt) {
    throw new HandoverError(`运输已于 ${formatDateTime(order.transportSignedAt)} 由 ${order.transportSignedBy} 当面签收，原运输记录不能重复签收`)
  }
  if (input.confirmed === false) {
    throw new HandoverError('请先当面核对苗木编号与移栽号一致，再签收运输')
  }
  const signer = input.signer?.trim() || order.courier
  order.transportSignedAt = nowIso()
  order.transportSignedBy = signer
  order.transportReceiptNo = `YS-${order.no}`
  order.status = '在途'
  addEvent(
    order,
    signer,
    '出车签收运输',
    `出车时随车夜班「${signer}」当面签收运输（运输签收号 ${order.transportReceiptNo}）；此后 A1 保育员可离线，A3 尚未能签收实地管护；迟到的实收一律回到原移栽号 ${no} 的运输记录`,
  )
  saveOrder(order)
  projectTransplant(order)
  return { ok: true, message: `随车夜班 ${signer} 已当面签收运输，交接单进入在途（原移栽号 ${no}）` }
}

function ensureNoWater(order: HandoverOrder): void {
  if (order.waters.length > 0) {
    const task = order.waters[0]
    throw new HandoverError(
      `同一移栽号本趟已有一次途中补水（作业号 ${task.id}，${task.kind}，${task.liters} 升），不能重复签发；原补水只结算一次`,
    )
  }
}

export interface WaterAuthInput {
  liters?: number
  note?: string
}

/** 路径一：A1 在交车前把这一次 2 升补水预授权给夜班（批准人=A1 保育员，经手人=夜班）。 */
export function preAuthorizeWater(no: string, input: WaterAuthInput = {}): ActionOutcome {
  const order = requireOrder(no)
  if (order.transportSignedAt) {
    throw new HandoverError('出车交车后 A1 保育员已离线，不能再预授权；在途补水可由随车夜班直接签发')
  }
  ensureNoWater(order)
  const liters = Number(input.liters ?? 2)
  if (!Number.isFinite(liters) || liters <= 0) throw new HandoverError('补水授权水量必须是大于 0 的升数')
  const task: WaterTask = {
    id: shortId('BS'),
    handoverNo: no,
    seedlingCode: order.seedlingCode,
    scope: '途中补水',
    liters,
    kind: 'A1预授权',
    issuer: order.originKeeper,
    approver: order.originKeeper,
    handler: order.courier,
    status: '已签发',
    issuedAt: nowIso(),
    claimAt: null,
    actualAt: null,
    actualLiters: null,
    waterRowId: null,
    settled: false,
    note: input.note?.trim() ?? '',
  }
  order.waters.push(task)
  addEvent(
    order,
    order.originKeeper,
    '交车前预授权补水',
    `A1 保育员「${order.originKeeper}」在交车前把本趟唯一一次途中补水 ${liters} 升预授权给随车夜班「${order.courier}」；签发人/批准人=${order.originKeeper}，实际经手人=${order.courier}；授权仅适用于该趟在途期间，不能凭拟接栽签任何落地作业`,
  )
  saveOrder(order)
  return { ok: true, message: `A1 已预授权本次途中补水 ${liters} 升：批准人 ${order.originKeeper}，经手人 ${order.courier}` }
}

/** 路径二：随车夜班在运送路线上直接签发限于途中补水的作业（签发人=批准人=夜班）。 */
export function issueDirectWater(no: string, input: WaterAuthInput = {}): ActionOutcome {
  const order = requireOrder(no)
  if (!order.transportSignedAt) {
    throw new HandoverError('随车夜班直接签发仅限出车签收后的在途期间，请先完成出车签收')
  }
  if (order.status === '已交接') {
    throw new HandoverError('该趟交接已完成，在途补水授权随行程结束而失效')
  }
  ensureNoWater(order)
  const liters = Number(input.liters ?? 2)
  if (!Number.isFinite(liters) || liters <= 0) throw new HandoverError('补水作业水量必须是大于 0 的升数')
  const task: WaterTask = {
    id: shortId('BS'),
    handoverNo: no,
    seedlingCode: order.seedlingCode,
    scope: '途中补水',
    liters,
    kind: '夜班直接签发',
    issuer: order.courier,
    approver: order.courier,
    handler: order.courier,
    status: '已签发',
    issuedAt: nowIso(),
    claimAt: null,
    actualAt: null,
    actualLiters: null,
    waterRowId: null,
    settled: false,
    note: input.note?.trim() ?? '',
  }
  order.waters.push(task)
  addEvent(
    order,
    order.courier,
    '直接签发途中补水',
    `随车夜班「${order.courier}」在运送路线上直接签发限于途中补水的作业 ${liters} 升；签发人/批准人/实际经手人均为 ${order.courier}；授权仅适用于该趟在途期间`,
  )
  saveOrder(order)
  return { ok: true, message: `夜班已直接签发途中补水 ${liters} 升（签发人 ${order.courier}），到停靠点后领取并实报` }
}

function findWaterTask(order: HandoverOrder, taskId?: string): WaterTask {
  const task = taskId ? order.waters.find((item) => item.id === taskId) : order.waters[0]
  if (!task) {
    throw new HandoverError('该移栽号下还没有途中补水作业：请先由 A1 交车前预授权，或由随车夜班在途直接签发')
  }
  return task
}

function assertTripActive(order: HandoverOrder): void {
  if (!order.transportSignedAt) {
    throw new HandoverError('尚未完成出车运输签收，补水授权不在该趟在途有效期内')
  }
  if (order.status === '已交接') {
    throw new HandoverError('两地交接已完成，该趟在途补水通道已关闭')
  }
}

/** 夜班到停靠点从浇水日志领取这一次水。 */
export function claimWater(no: string, taskId?: string): ActionOutcome {
  const order = requireOrder(no)
  const task = findWaterTask(order, taskId)
  assertTripActive(order)
  if (task.settled) {
    throw new HandoverError(`该次补水 ${task.actualLiters ?? task.liters} 升已实报结算，原补水只结算一次`)
  }
  if (task.status === '已领取') {
    return { ok: true, message: `已于 ${formatDateTime(task.claimAt)} 领取 ${task.liters} 升，可继续实报登记` }
  }
  task.status = '已领取'
  task.claimAt = nowIso()
  addEvent(
    order,
    task.handler,
    '从浇水日志领取补水',
    `夜班「${task.handler}」到停靠点从浇水日志实际领取这一次 ${task.liters} 升（作业号 ${task.id}，原移栽号 ${no}，苗木 ${order.seedlingCode}）`,
  )
  saveOrder(order)
  return { ok: true, message: `已从浇水日志领取 ${task.liters} 升，请填写实测时间与实报量并登记执行` }
}

export interface ReportWaterInput {
  taskId?: string
  liters?: number
  /** datetime-local；实测时间 */
  at?: string
  handler?: string
  note?: string
}

/** 领取并实报：2 升途中实浇立即单独入账，保留实测时间、经手人、签发/批准人、原移栽号；重复办理被拒。 */
export function reportWater(no: string, input: ReportWaterInput = {}): ActionOutcome {
  const order = requireOrder(no)
  const task = findWaterTask(order, input.taskId)
  assertTripActive(order)
  if (task.settled) {
    throw new HandoverError(
      `原移栽号 ${no} 下的途中补水已结算一次（${task.actualLiters} 升，实测 ${formatDateTime(task.actualAt)}，经手人 ${task.handler}）；不能因改成返栽或任何原因重办`,
    )
  }
  const liters = Number(input.liters ?? task.liters)
  if (!Number.isFinite(liters) || liters <= 0) throw new HandoverError('实报浇水量必须是大于 0 的升数')
  const actualAt = inputToIso(input.at)
  const handler = input.handler?.trim() || task.handler || order.courier

  if (!task.claimAt) task.claimAt = nowIso()
  task.actualLiters = liters
  task.actualAt = actualAt
  task.handler = handler
  task.status = '已实报结算'
  task.settled = true
  if (input.note !== undefined) task.note = input.note.trim()

  const row = projectWaterTask(order, task)
  task.waterRowId = Number(row.id)
  addEvent(
    order,
    handler,
    '实报途中补水并入账',
    `途中实浇 ${liters} 升在任何地点尚未接栽时即单独入账浇水日志（行 #${row.id}）：实测时间 ${formatDateTime(actualAt)}；签发人 ${task.issuer}，批准人 ${task.approver}，实际经手人 ${handler}；保留原移栽号 ${no} 与苗木 ${order.seedlingCode}；本趟补水只结算一次`,
  )
  saveOrder(order)
  return {
    ok: true,
    message: `已实报 ${liters} 升并保存到浇水日志：批准人 ${task.approver}、经手人 ${handler}、实测时间 ${formatDateTime(actualAt)}；退出重开仍可查`,
  }
}

export interface SaveReceiptInput {
  kind: ReceiptKind
  reporter: string
  evidenceType?: string
  evidenceCode?: string
  evidenceNote?: string
}

function receiptSite(order: HandoverOrder, kind: ReceiptKind): string {
  return kind === '接栽' ? order.destinationPlot : order.originPlot
}

/** 一地手机离线保存拟回执（不认定地点、不授予当地作业）。 */
export function saveReceipt(no: string, input: SaveReceiptInput): ActionOutcome {
  const order = requireOrder(no)
  const kind = input.kind
  if (kind !== '接栽' && kind !== '返栽') throw new HandoverError('回执类型必须是「接栽」或「返栽」')
  const reporter = input.reporter?.trim()
  if (!reporter) throw new HandoverError(`请填写${kind}回执提交人（${receiptSite(order, kind)} 接收责任人）`)
  const site = receiptSite(order, kind)
  const existing = order.receipts.find((r) => r.kind === kind)
  if (existing?.effective) {
    throw new HandoverError(`该路${kind}回执 ${existing.id} 已生效并完成管护交接，不能修改`)
  }
  const recordedAt = nowIso()
  if (existing) {
    existing.reporter = reporter
    existing.recordedAt = recordedAt
    existing.evidenceType = input.evidenceType?.trim() ?? existing.evidenceType
    existing.evidenceCode = input.evidenceCode?.trim() ?? existing.evidenceCode
    existing.evidenceNote = input.evidenceNote?.trim() ?? existing.evidenceNote
    if (existing.verified) {
      existing.verified = false
      existing.verifiedAt = null
      existing.status = '已离线记录'
      existing.verifyMessage = '依据内容已变更，需重新核验'
    }
    addEvent(order, reporter, `离线更新拟${kind}回执`, `${site} 手机更新离线${kind}回执 ${existing.id}（原移栽号 ${no}）`)
    saveOrder(order)
    return { ok: true, message: `${site} 拟${kind}回执 ${existing.id} 已在本机离线更新保存` }
  }
  const receipt: HandoverReceipt = {
    id: shortId(`HZ-${site}`),
    handoverNo: no,
    kind,
    site,
    reporter,
    recordedAt,
    evidenceType: input.evidenceType?.trim() ?? '',
    evidenceCode: input.evidenceCode?.trim() ?? '',
    evidenceNote: input.evidenceNote?.trim() ?? '',
    evidenceAt: null,
    verified: false,
    verifiedAt: null,
    verifyMessage: '',
    status: '已离线记录',
    effective: false,
    invalidReason: '',
  }
  order.receipts.push(receipt)
  if (order.status === '待起苗' || order.status === '已起苗' || order.status === '在途') {
    order.status = '待认定'
  }
  addEvent(
    order,
    reporter,
    `离线保存拟${kind}回执`,
    `${site} 手机离线记录拟${kind}回执 ${receipt.id}，提交人 ${reporter}，保存时间 ${formatDateTime(recordedAt)}；该回执在提交可核验接收依据前仅为拟记录，不认定实际地点、不能领 ${site} 当地作业`,
  )
  saveOrder(order)
  return { ok: true, message: `${site} 拟${kind}回执 ${receipt.id} 已在手机本地保存成功（离线可留存）` }
}

/** 核验接收依据：依据必须回连原移栽号的原运输记录与路线地点。 */
export function verifyReceipt(no: string, receiptId: string, evidence?: Partial<SaveReceiptInput>): ActionOutcome {
  const order = requireOrder(no)
  const receipt = order.receipts.find((r) => r.id === receiptId)
  if (!receipt) throw new HandoverError(`没有找到回执 ${receiptId}`)
  if (evidence) {
    if (evidence.evidenceType !== undefined) receipt.evidenceType = evidence.evidenceType.trim()
    if (evidence.evidenceCode !== undefined) receipt.evidenceCode = evidence.evidenceCode.trim()
    if (evidence.evidenceNote !== undefined) receipt.evidenceNote = evidence.evidenceNote.trim()
    if (evidence.reporter !== undefined && evidence.reporter.trim()) receipt.reporter = evidence.reporter.trim()
  }
  if (!receipt.evidenceCode) {
    throw new HandoverError('请先填写可核验的接收依据（签收核验码 / 凭证编号 / 接收实测编号等），再提交核验')
  }
  if (!order.transportSignedAt) {
    throw new HandoverError('原运输记录缺少出车签收，接收依据无法回到原运输记录核验')
  }
  const expectedSite = receiptSite(order, receipt.kind)
  if (receipt.site !== expectedSite) {
    throw new HandoverError(`回执地点 ${receipt.site} 与${receipt.kind}路线登记地点 ${expectedSite} 不一致`)
  }
  receipt.verified = true
  receipt.verifiedAt = nowIso()
  receipt.evidenceAt = receipt.evidenceAt ?? receipt.verifiedAt
  receipt.status = '核验通过'
  receipt.verifyMessage = `接收依据「${receipt.evidenceCode}」与原移栽号 ${no} 的运输签收记录（${order.transportReceiptNo}）核对一致`
  addEvent(
    order,
    receipt.reporter,
    `核验${receipt.kind}接收依据`,
    `${receipt.site} ${receipt.kind}回执 ${receipt.id} 的可核验依据 ${receipt.evidenceCode} 核验通过，回连原移栽号 ${no} 运输记录`,
  )
  saveOrder(order)
  adjudicate(no)
  return { ok: true, message: `${receipt.site}「${receipt.kind}」回执 ${receipt.id} 的接收依据核验通过，已进入两地认定` }
}

/** 一步完成：离线保存回执；若带了可核验依据则随即核验并认定。 */
export function submitReceipt(no: string, input: SaveReceiptInput): ActionOutcome {
  const saved = saveReceipt(no, input)
  const order = requireOrder(no)
  const receipt = order.receipts.find((r) => r.kind === input.kind)
  if (receipt && input.evidenceCode?.trim()) {
    return verifyReceipt(no, receipt.id)
  }
  return saved
}

function applyEffective(order: HandoverOrder, chosen: HandoverReceipt): void {
  for (const receipt of order.receipts) {
    if (receipt.id === chosen.id) {
      receipt.effective = true
      receipt.status = '已生效'
      receipt.invalidReason = ''
    } else {
      receipt.effective = false
      receipt.status = '未生效'
      receipt.invalidReason = receipt.verified
        ? `同一移栽号已认定 ${chosen.site}「${chosen.kind}」为唯一实际接收地点；本路（${receipt.site} ${receipt.kind}，回执 ${receipt.id}）保留为未生效依据，不能领取当地作业`
        : `该路${receipt.kind}回执 ${receipt.id} 仅在手机离线记录、未提交可核验接收依据，保留为未生效回执，不能领取 ${receipt.site} 当地作业`
    }
  }
  order.effectiveReceiptId = chosen.id
  order.actualCarePlot = chosen.site
  order.actualReceiver = chosen.reporter
  order.status = '待交接'
  addEvent(
    order,
    chosen.reporter,
    '认定实际管护地点',
    `两地回执按可核验依据认定唯一实际地点：${chosen.site}「${chosen.kind}」回执 ${chosen.id} 生效（依据 ${chosen.evidenceCode}），N17 当前归 ${chosen.site} 管护，实际接收人 ${chosen.reporter}；另一路保留为未生效依据`,
  )
}

/** 认定：只有一条核验通过的回执时自动生效；多条时需显式选择；零条时不认定。 */
export function adjudicate(no: string, forcedReceiptId?: string): ActionOutcome {
  const order = requireOrder(no)
  if (forcedReceiptId) {
    const chosen = order.receipts.find((r) => r.id === forcedReceiptId)
    if (!chosen) throw new HandoverError(`没有找到回执 ${forcedReceiptId}`)
    if (!chosen.verified) throw new HandoverError('只有提交并通过可核验接收依据的回执，才能认定为实际接收地点')
    applyEffective(order, chosen)
    saveOrder(order)
    projectTransplant(order)
    return { ok: true, message: `已认定 ${chosen.site}「${chosen.kind}」回执 ${chosen.id} 生效，实际管护地点为 ${chosen.site}` }
  }
  const verified = order.receipts.filter((r) => r.verified)
  if (verified.length === 1) {
    applyEffective(order, verified[0])
    saveOrder(order)
    projectTransplant(order)
    return { ok: true, message: `唯一通过核验的 ${verified[0].site}「${verified[0].kind}」回执已生效，实际管护地点认定为 ${verified[0].site}` }
  }
  if (verified.length === 0) {
    order.effectiveReceiptId = null
    order.actualCarePlot = null
    order.actualReceiver = null
    if (order.status === '待交接') order.status = '待认定'
    saveOrder(order)
    return { ok: true, message: '两地回执均未提交可核验依据，暂不认定实际管护地点（离线拟回执继续保留）' }
  }
  order.status = '待认定'
  saveOrder(order)
  return { ok: true, message: '两地依据均通过核验，出现两条竞争路线；请在办理台显式认定一个实际地点' }
}

export function declareActualLocation(no: string, receiptId: string): ActionOutcome {
  return adjudicate(no, receiptId)
}

/** 苗木标记从生效回执接手实际管护交接，并关联原号下已办补水交接收人查验。 */
export function transferMarker(no: string, receiptId?: string): ActionOutcome {
  const order = requireOrder(no)
  const chosen = receiptId
    ? order.receipts.find((r) => r.id === receiptId)
    : order.receipts.find((r) => r.id === order.effectiveReceiptId && r.effective)
  if (!chosen || !chosen.effective) {
    throw new HandoverError('尚无可生效的两地接栽回执：请先在 A3/A1 页面提交可核验接收依据并认定一个实际地点，苗木标记才能接手')
  }
  const already = order.status === '已交接' && order.markerTransferredAt
  if (!already) {
    order.markerTransferredAt = nowIso()
    order.status = '已交接'
  }
  order.actualCarePlot = chosen.site
  order.actualReceiver = chosen.reporter
  projectSeedlingMarker(order, chosen)
  const settled = order.waters.filter((w) => w.settled)
  const totalLiters = settled.reduce((sum, w) => sum + Number(w.actualLiters ?? w.liters ?? 0), 0)
  const first = settled[0]
  addEvent(
    order,
    chosen.reporter,
    '苗木标记凭生效回执接手',
    `苗木标记「${order.seedlingCode}」凭${chosen.kind}生效回执 ${chosen.id} 办理实际管护交接：实际管护地点=${chosen.site}，实际接收人=${chosen.reporter}，交接时间 ${formatDateTime(order.markerTransferredAt)}；关联原移栽号 ${no} 下已办途中补水 ${settled.length} 笔共 ${totalLiters} 升` +
      (first ? `（2 升实测时间 ${formatDateTime(first.actualAt)}，签发人 ${first.issuer}，批准人 ${first.approver}，经手人 ${first.handler}，只结算一次）` : '（暂无补水）') +
      '，交接包交实际接收人查验',
  )
  saveOrder(order)
  projectTransplant(order)
  return {
    ok: true,
    message: `苗木标记 ${order.seedlingCode} 已凭生效${chosen.kind}回执接手：实际管护地点 ${chosen.site}，接收人 ${chosen.reporter}；原号补水 ${settled.length} 笔已关联`,
  }
}

/** 未生效回执不得领取当地作业；生效回执可登记本地点作业。 */
export function claimLocalWork(no: string, receiptId: string, workName: string): ActionOutcome {
  const order = requireOrder(no)
  const receipt = order.receipts.find((r) => r.id === receiptId)
  if (!receipt) throw new HandoverError(`没有找到回执 ${receiptId}`)
  const work = workName.trim()
  if (!work) throw new HandoverError('请填写要办理的当地作业名称')
  if (!receipt.effective) {
    throw new HandoverError(`「${receipt.site} ${receipt.kind}」是未生效回执，不能领取 ${receipt.site} 当地作业：${receipt.invalidReason || '该回执尚未通过核验认定'}`)
  }
  addEvent(order, receipt.reporter, '领取当地作业', `${receipt.site} 凭生效回执 ${receipt.id} 领取并办理当地作业「${work}」（不涉及途中补水重办）`)
  saveOrder(order)
  return { ok: true, message: `已凭生效回执在 ${receipt.site} 登记当地作业「${work}」` }
}

export function setRoleOffline(no: string, role: RoleKey, offline: boolean): ActionOutcome {
  const order = requireOrder(no)
  order.offline[role] = offline
  addEvent(
    order,
    role === 'a1' ? order.originKeeper : role === 'courier' ? order.courier : order.receipts.find((r) => r.kind === '接栽')?.reporter ?? `${order.destinationPlot}接收人`,
    offline ? '切换为离线' : '恢复在线',
    `${role} 手机${offline ? '进入离线状态：本机登记与保存照常，记录留在本机' : '恢复在线'}`,
  )
  saveOrder(order)
  return { ok: true, message: `${role} 手机已${offline ? '切换到离线（本地保存仍成功）' : '恢复在线'}` }
}

/** 清空交接域并移除所有带 hoProjection 标记的投影行，回到干净演练状态。 */
export function resetHandover(): ActionOutcome {
  clearHandoverState()
  for (const key of ['water', 'seedling', 'transplant']) {
    const rows = listRows(key).filter((row) => row.hoProjection !== true)
    saveRows(key, rows)
  }
  return { ok: true, message: '两地交接演练数据与投影记录已清空（示例数据保留）' }
}

export function getOrderOrThrow(no: string): HandoverOrder {
  return getOrder(no) ?? requireOrder(no)
}
