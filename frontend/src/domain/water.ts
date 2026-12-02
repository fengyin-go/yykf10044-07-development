import type { EntryRow } from '@/data/types'

export const MODULE = 'water'
export const ENTITY = '浇水日志'
export const NAME = '浇水日志'
export const OPERATION_TERM = "确认浇水"
export const FIELDS = ["浇水日期", "浇水量升", "浇水方式", "水源类型", "登记编号", "负责人", "附注", "作业类型", "关联移栽号", "苗木编号", "签发人", "批准人", "经手人", "领取时间", "实测时间", "授权方式", "结算状态"]
export const REQUIRED_FIELDS = ["浇水日期", "浇水量升", "浇水方式"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认浇水": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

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
