/** AcFun returns a combined URL for stream-settings and a server/key pair for stream-url. */
export function splitRtmpUrlAndKey(full: string, separateKey?: string) {
  let url = String(full || '').trim()
  const key = String(separateKey || '').trim()
  if (!url) return {server: '', key}
  if (!/^rtmps?:\/\//i.test(url)) url = 'rtmp://' + url
  if (key) return {server: url, key}
  const query = url.indexOf('?')
  const address = query < 0 ? url : url.slice(0, query)
  const slash = address.lastIndexOf('/')
  if (slash <= address.indexOf('://') + 2) return {server: url, key: ''}
  return {server: address.slice(0, slash), key: url.slice(slash + 1)}
}

/** Keep the server, OBS key and probe name tied to a single platform reply. */
export function streamTarget(config: {
  streamPushAddress?: unknown; rtmpServer?: unknown; rtmpUrl?: unknown
  streamKey?: unknown; streamName?: unknown
} | null | undefined) {
  if (!config || typeof config !== 'object') return null
  const clean = (v: unknown) => typeof v === 'string' ? v.trim() : ''
  const explicit = clean(config.rtmpServer) || clean(config.rtmpUrl)
  const separate = clean(config.streamKey)
  const rows = Array.isArray(config.streamPushAddress) ? config.streamPushAddress : []
  const candidates = explicit ? [explicit, ...rows] : rows
  for (const addr of candidates) {
    const raw = clean(addr)
    if (!raw || /\s/.test(raw) || (/^\w+:\/\//.test(raw) && !/^rtmps?:\/\//i.test(raw))) continue
    const usePair = addr === explicit && !!separate
    if (!usePair && /^rtmps?:\/\/[^/?]+\/live\/?$/i.test(raw)) continue
    const {server, key} = splitRtmpUrlAndKey(raw, usePair ? separate : undefined)
    if (!key || /[\s#]/.test(key) || !/^rtmps?:\/\/[^/?#@\s]+(?:\/[^?#\s]*)?$/i.test(server)) continue
    const streamName = clean(config.streamName) || key.split('?')[0]
    if (!streamName || /[\s?#]/.test(streamName)) continue
    return {server, key, streamName}
  }
  return null
}

/** Empty transcode entries are delivered before there is a usable picture. */
export function signalResolution(rows: unknown[]): string {
  for (const row of rows) {
    const value = (row as { resolution?: unknown } | null)?.resolution
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const raw = String(value).trim()
    const size = /^([1-9]\d{1,4})\s*[xX×*]\s*([1-9]\d{1,4})(?:\s*[pPiI])?$/.exec(raw)
    if (size) return size[1] + ' × ' + size[2]
    if (/^(?:[1-9]\d{1,4}[pPiI]?|[1-9]\d?[kK])$/.test(raw)) return raw
  }
  return ''
}
