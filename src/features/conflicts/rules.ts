import type { Element } from '../tasks/domain/model'
import type { DataKey, Rule } from './types'
export const categories = ['几何形态关系','空间拓扑关系','空间度量关系','空间方位关系','规律一致性关系','环境适宜性关系']
const water: DataKey[] = ['river','lake']; const vegetation: DataKey[] = ['trees','farmland','grass']
const rule = (id: string, name: string, category: string, required: DataKey[][], domain: Rule['domain'] = '自然', source: Rule['source'] = '体系图'): Rule => ({id,name,category,requires:required,domain,source,version:1,family:categories.indexOf(category)<4?'空间结构关系':'成因机制关系',elements:[...new Set(required.flat().filter((e): e is Element => e!=='roads'))]})
export const rules: Rule[] = [
 rule('river-topology','河网拓扑连通性','空间拓扑关系',[['river']]),rule('river-lake','河流湖泊连接性','空间拓扑关系',[['river'],['lake']]),
 rule('tree-distance','树木个体间距协调性','空间度量关系',[['trees']]),rule('water-vegetation','水体-植被邻近性','空间度量关系',[water,vegetation]),
 rule('river-terrain','河网地形汇水一致性','规律一致性关系',[['river'],['terrain']]),rule('lake-level','湖泊水位高程协调性','规律一致性关系',[['lake'],['terrain']]),
 rule('tree-terrain','地形树木环境适宜性','环境适宜性关系',[['terrain'],['trees']]),
 rule('river-shape','河道几何自交','几何形态关系',[['river']],'自然','扩展示例'),rule('vegetation-direction','植被相对水体方位','空间方位关系',[water,vegetation],'自然','扩展示例'),
 rule('population-range','人流通行范围协调性','空间拓扑关系',[['population'],['roads']],'人文','扩展示例'),
 rule('vehicle-range','机动车轨迹与道路协调性','空间度量关系',[['vehicles'],['roads']],'人文','扩展示例'),
 rule('bicycle-range','非机动车轨迹与道路协调性','空间度量关系',[['bicycles'],['roads']],'人文','扩展示例'),
 rule('traffic-direction','车流与通行方向一致性','规律一致性关系',[['vehicles','bicycles'],['roads']],'人文','扩展示例'),
]
