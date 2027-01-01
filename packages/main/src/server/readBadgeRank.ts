import { apiGet } from 'acfunlive-http-api/dist/core/ApiUtils'
import type { AcFunLiveApi } from 'acfunlive-http-api'
import type { ApiResponse, BadgeRank } from 'acfunlive-http-api/dist/types'

type RankEntry = {
  userId?: number | string
  userInfo?: { id?: string, name?: string, headUrl?: string, avatarImage?: string }
  nickname?: string
  avatar?: string
  medalLevel?: number
  level?: number
  friendshipDegree?: number
}
type RankData = { friendshipDegreeRank?: RankEntry[], rankList?: RankEntry[], hasFansClub?: boolean }

// SDK 1.1.0 reads only rankList. Keep its authenticated transport and support both response formats.
export async function readBadgeRank(api: AcFunLiveApi, uid: number): Promise<ApiResponse<BadgeRank[]>> {
  if (!Number.isSafeInteger(uid) || uid <= 0) return {success: false, error: '无效的主播 UID'}
  const url = 'https://live.acfun.cn/rest/pc-direct/fansClub/friendshipDegreeRankInfo?uperId=' + uid
  const response = await apiGet<RankData>(api.getHttpClient(), url, '获取守护榜')
  if (!response.success) return {success: false, error: '获取守护榜失败', code: response.code}
  const body = response.data
  const rows = body?.friendshipDegreeRank ?? body?.rankList ?? (body?.hasFansClub === false ? [] : null)
  if (!Array.isArray(rows)) return {success: false, error: '无法识别守护榜数据'}
  const data: BadgeRank[] = []
  for (const row of rows) {
    const user = row?.userInfo
    const id = Number(row?.userId ?? user?.id)
    if (!Number.isSafeInteger(id) || id <= 0) return {success: false, error: '无效的守护榜用户数据'}
    data.push({
      userID: id,
      nickname: String(user?.name || row.nickname || ''),
      avatar: String(user?.headUrl || user?.avatarImage || row.avatar || ''),
      level: Number(row.medalLevel ?? row.level) || 0,
      experience: Number(row.friendshipDegree) || 0,
      rank: data.length + 1
    })
  }
  return {success: true, data}
}
