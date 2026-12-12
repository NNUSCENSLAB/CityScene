import { createApp } from 'vue'
import { DatePicker, Descriptions, Modal, Progress, Alert, Badge, Button, Checkbox, ConfigProvider, Drawer, Form, Input, InputNumber, Radio, Select, Switch, Table, Tabs, Tag, Textarea, Tooltip, Upload } from '@arco-design/web-vue'
import '@arco-design/web-vue/dist/arco.css'
import App from './App.vue'
import { router } from '../router'
import '../styles/theme.css'
import '../styles/tasks.css'

const app = createApp(App)
for (const component of [DatePicker, Descriptions, Modal, Progress, Alert, Badge, Button, Checkbox, ConfigProvider, Drawer, Form, Input, InputNumber, Radio, Select, Switch, Table, Tabs, Tag, Textarea, Tooltip, Upload]) {
  app.use(component)
}
app.use(router).mount('#app')
