import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import HandoverList from '@/views/handover/HandoverList.vue'
import HandoverDetail from '@/views/handover/HandoverDetail.vue'
import PhonePage from '@/views/handover/PhonePage.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/handover', name: 'handover-list', component: HandoverList },
    { path: '/handover/:no', name: 'handover-detail', component: HandoverDetail },
    { path: '/m', name: 'phone-picker', component: PhonePage },
    { path: '/m/:role', name: 'phone-role', component: PhonePage },
    { path: '/m/:role/:no', name: 'phone-page', component: PhonePage },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
