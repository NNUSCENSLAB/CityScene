import { computed, onMounted, reactive, ref } from 'vue'
import { Message } from '@arco-design/web-vue'
import { sampleFor, samplePackages } from './files'
import type { DatasetAsset } from './model'
import type { Version } from '../tasks/domain/model'
const availability = reactive<Record<string, boolean>>({})
let checking: Promise<void> | undefined
async function checkPackages() {
  checking ??= Promise.all(samplePackages.map(async sample => {
    try { const response = await fetch(sample.url, { method: 'HEAD' }); availability[sample.url] = response.ok && /zip/.test(response.headers.get('Content-Type') ?? '') && Number(response.headers.get('Content-Length')) === sample.bytes }
    catch { availability[sample.url] = false }
  })).then(() => {})
  return checking
}
export function useAssetDownloads() {
  const downloading = ref(false)
  onMounted(checkPackages)
  const ready = (asset: DatasetAsset, version: Version) => { const sample = sampleFor(asset, version); return Boolean(sample && availability[sample.url]) }
  async function download(asset: DatasetAsset, version: Version) {
    const sample = sampleFor(asset, version)
    if (!sample || !availability[sample.url] || downloading.value) return
    downloading.value = true
    try {
      const response = await fetch(sample.url); if (!response.ok) throw Error('下载文件获取失败')
      const bytes = await response.arrayBuffer(); const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('')
      if (bytes.byteLength !== sample.bytes || digest !== sample.sha256) throw Error('下载文件与当前版本不匹配')
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' })); const link = document.createElement('a'); link.href = url; link.download = sample.filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) { availability[sample.url] = false; Message.error((error as Error).message) }
    finally { downloading.value = false }
  }
  return { ready, download, downloading, checking: computed(() => samplePackages.some(sample => availability[sample.url] === undefined)) }
}
