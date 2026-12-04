import { listMeta } from '@/utils/cloud'
import type { Location, Category } from '@/models/item'

/**
 * 获取位置树 + 品类列表（一次请求搞定）
 */
export async function fetchMeta() {
  return listMeta()
}

export type { Location, Category }
