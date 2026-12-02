import type { EntryRow } from '@/data/types'

export const MODULE = 'transplant'
export const ENTITY = '移栽记录'
export const NAME = '移栽记录'
export const OPERATION_TERM = "确认移栽"
export const FIELDS = ["移栽日期", "移出样地", "移入样地", "移栽原因", "登记编号", "负责人", "附注", "实际管护地点", "生效回执号", "交接状态"]
export const REQUIRED_FIELDS = ["移栽日期", "移出样地", "移入样地"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认移栽": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}
