import type { EntryRow } from '@/data/types'

export const MODULE = 'seedling'
export const ENTITY = '苗木'
export const NAME = '苗木标记'
export const OPERATION_TERM = "确认苗木"
export const FIELDS = ["苗木编号", "树种名称", "种植日期", "株高厘米", "登记编号", "负责人", "附注", "当前管护地点", "关联移栽号", "管护回执号"]
export const REQUIRED_FIELDS = ["苗木编号", "树种名称", "种植日期"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认苗木": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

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
