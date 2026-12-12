import { Modal } from '@arco-design/web-vue'

export function confirmAction(content: string, title = '操作确认'): Promise<boolean> {
  return new Promise(resolve => {
    Modal.confirm({
      title,
      content,
      okText: '确定',
      cancelText: '取消',
      maskClosable: false,
      onOk: () => { resolve(true) },
      onCancel: () => { resolve(false) },
    })
  })
}
