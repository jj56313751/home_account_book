import { parseVoice, lookupBarcode } from '@/utils/cloud'
import type {
  ParseVoiceOutput, LookupBarcodeOutput
} from '@/utils/cloud/types'

/**
 * 语音解析（传入已转好的文本）
 */
export async function parseVoiceText(text: string) {
  return parseVoice({ text })
}

/**
 * 条码查询
 */
export async function scanBarcode(barcode: string) {
  return lookupBarcode({ barcode })
}

export type { ParseVoiceOutput, LookupBarcodeOutput }
