import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import './styles/global.css'
// 注册 window.nurseryHandover 自动化/验收入口（不影响界面）
import './handover/bridge'

const app = createApp(App)
app.use(router)
app.mount('#app')
