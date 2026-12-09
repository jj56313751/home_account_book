import { parseVoice, lookupBarcode, parseImage } from '@/utils/cloud'
import type {
  ParseVoiceOutput, LookupBarcodeOutput, ParseImageOutput
} from '@/utils/cloud/types'

/**
 * 语音解析（传入已转好的文本）
 */
export async function parseVoiceText(text: string) {
  return parseVoice({ text })
}

/**
 * 语音解析（传入云存储录音 fileID，由云函数调用腾讯云 ASR）
 */
export async function parseVoiceAudio(fileID: string) {
  return parseVoice({ fileID })
}

/**
 * 条码查询
 */
export async function scanBarcode(barcode: string) {
  return lookupBarcode({ barcode })
}

/**
 * 拍照识别（家庭 AI 配置）
 */
export async function recognizeImage(fileID: string) {
  return parseImage({ fileID })
}

export type { ParseVoiceOutput, LookupBarcodeOutput, ParseImageOutput }
