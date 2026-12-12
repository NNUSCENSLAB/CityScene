import samples from './samples.json'
import type { Element, Version } from '../tasks/domain/model'
import { productionRun, sampleSignature } from './model'
import type { DatasetAsset } from './model'
export interface AssetFile { element: Element; filename: string; format: string; bytes: number; features: number }
export interface SamplePackage { taskId: string; datasetId: string; versionNumber: number; signature: string; url: string; filename: string; bytes: number; sha256: string; files: AssetFile[] }
export const samplePackages = samples as SamplePackage[]
export function sampleFor(asset: DatasetAsset, version: Version) {
  if (!productionRun(asset, version)) return undefined
  return samplePackages.find(sample => sample.taskId === asset.task.id && sample.datasetId === asset.id && sample.versionNumber === version.number && sample.signature === sampleSignature(version) && sample.files.length === Object.keys(version.components).length && sample.files.every(file => Boolean(version.components[file.element])))
}
