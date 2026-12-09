import {
  authLogin, familyCurrent, familyCreate, familyJoin, familyMembers,
  familyInvite, familyRemoveMember, familyLeave, familyMigrate,
  aiConfigGet, aiConfigUpdate, aiConfigTest
} from '@/utils/cloud'
import type {
  AuthLoginInput, FamilyCreateInput, FamilyJoinInput, FamilyInviteInput,
  FamilyRemoveMemberInput, AiConfigInput
} from '@/utils/cloud/types'

/** 微信登录 */
export async function login(input?: AuthLoginInput) {
  return authLogin(input)
}

/** 当前用户与家庭信息 */
export async function fetchFamilyCurrent() {
  return familyCurrent()
}

/** 创建家庭 */
export async function createFamily(input: FamilyCreateInput) {
  return familyCreate(input)
}

/** 邀请码加入家庭 */
export async function joinFamily(input: FamilyJoinInput) {
  return familyJoin(input)
}

/** 家庭成员列表 */
export async function fetchFamilyMembers() {
  return familyMembers()
}

/** 生成/刷新邀请码 */
export async function refreshInvite(input?: FamilyInviteInput) {
  return familyInvite(input)
}

/** 移除成员 */
export async function removeFamilyMember(input: FamilyRemoveMemberInput) {
  return familyRemoveMember(input)
}

/** 退出家庭 */
export async function leaveFamily() {
  return familyLeave()
}

/** 迁移历史数据 */
export async function migrateFamilyData() {
  return familyMigrate()
}

/** 获取家庭 AI 配置（掩码） */
export async function fetchAiConfig() {
  return aiConfigGet()
}

/** 更新家庭 AI 配置 */
export async function saveAiConfig(input: AiConfigInput) {
  return aiConfigUpdate(input)
}

/** 测试 AI 配置连通性 */
export async function testAiConfig(input?: AiConfigInput) {
  return aiConfigTest(input)
}

export type {
  AuthLoginInput, FamilyCreateInput, FamilyJoinInput, FamilyInviteInput,
  FamilyRemoveMemberInput, AiConfigInput
}
