import { ref } from 'vue'

import type { ActionOutcome } from './types'

export interface Notice {
  tone: 'success' | 'error' | 'info'
  text: string
}

/** 统一处理交接动作：捕获中文业务错误、显示提示、成功后通知父级刷新投影列表。 */
export function useHandoverAction(onChanged?: () => void) {
  const notice = ref<Notice | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  function show(tone: Notice['tone'], text: string, ttl = 7000): void {
    notice.value = { tone, text }
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      notice.value = null
    }, ttl)
  }

  function fail(error: unknown): void {
    show('error', error instanceof Error ? error.message : '操作失败，请核对后重试', 9000)
  }

  async function run(fn: () => ActionOutcome | void): Promise<boolean> {
    try {
      const result = fn()
      if (result && typeof result === 'object' && 'ok' in result) {
        if (result.ok) show('success', result.message)
        else show('error', result.message)
        if (result.ok) onChanged?.()
        return result.ok
      }
      show('success', '操作已完成')
      onChanged?.()
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }

  return { notice, show, fail, run }
}
