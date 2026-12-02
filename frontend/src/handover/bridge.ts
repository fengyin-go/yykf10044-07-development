import { handoverState, listOrders } from './store'
import * as service from './service'

/**
 * 暴露给浏览器自动化 / 验收脚本的稳定入口：
 * window.nurseryHandover.<action>(...)，状态在 window.nurseryHandover.state()。
 * 界面操作与该 API 走同一套 service 规则与持久化。
 */
const api = {
  state: () => JSON.parse(JSON.stringify(handoverState)),
  listOrders,
  createOrder: service.createOrder,
  loadCanonicalScenario: service.loadCanonicalScenario,
  liftSeedling: service.liftSeedling,
  signTransport: service.signTransport,
  preAuthorizeWater: service.preAuthorizeWater,
  issueDirectWater: service.issueDirectWater,
  claimWater: service.claimWater,
  reportWater: service.reportWater,
  saveReceipt: service.saveReceipt,
  verifyReceipt: service.verifyReceipt,
  submitReceipt: service.submitReceipt,
  adjudicate: service.adjudicate,
  declareActualLocation: service.declareActualLocation,
  transferMarker: service.transferMarker,
  claimLocalWork: service.claimLocalWork,
  setRoleOffline: service.setRoleOffline,
  resetHandover: service.resetHandover,
}

export type NurseryHandoverApi = typeof api

declare global {
  interface Window {
    nurseryHandover?: NurseryHandoverApi
  }
}

if (typeof window !== 'undefined') {
  window.nurseryHandover = api
}

export { api as nurseryHandoverApi }
