// Port of the per-shot review and ledger logic by KoroLiu and contributors.
// Changed to keep only allowlisted labels and counts. No asset or user IDs. See NOTICE.
import { check } from '../geometry.mjs'
const names = ['进字幕区', '出画', '压住', '看不清', '字太小', '读不完', '不动', '贴边']
const list = (x) => (Array.isArray(x) ? x : [])
function knownCodes(values) {
  const codes = new Set()
  for (const v of list(values)) {
    const kind = typeof v === 'string' ? (v.match(/^\s*\[([^\]]+)\]/u)?.[1] ?? v.trim()) : v?.类 || v?.kind
    if (names.includes(kind)) codes.add(kind)
    else codes.add('其他')
  }
  return Array.from(codes)
}
function attempt(row) {
  const flags = knownCodes([...list(row.毛病), ...list(row.小毛病)])
  const measured =
    typeof row.结果 === 'string' &&
    /^(过了|能渲)/.test(row.结果) &&
    !/(量没量成|量失败|没测|跳过)/.test(row.结果)
  return { measured, flags }
}

// Candidates are leads for a human, never automatically accepted corrections.
export function extractObservations(ledger) {
  check(ledger?.镜头 && typeof ledger.镜头 === 'object' && !Array.isArray(ledger.镜头), 'invalid shot ledger')
  const observations = []
  for (const [key, shot] of Object.entries(ledger.镜头)) {
    if (!/^[0-9]{1,5}$/.test(key) || !shot || typeof shot !== 'object') continue
    const calls = list(shot.调用).filter((c) => c && typeof c === 'object')
    const attempts = calls.filter((c) => c.做什么 === '试渲').map(attempt)
    const finalFlags = knownCodes([...list(shot.留下的毛病), ...list(shot.小毛病)])
    const rejected = attempts.findIndex((x) => x.measured && x.flags.includes('进字幕区'))
    const picked = typeof shot.结果 === 'string' ? shot.结果.match(/^现写第\s*(\d+)\s*版/) : null
    const version = picked ? Number(picked[1]) : null
    const chosen = version ? attempts[version - 1] : null
    const cleared = Boolean(
      rejected >= 0 &&
        chosen?.measured &&
        version - 1 > rejected &&
        !chosen.flags.includes('进字幕区') &&
        !finalFlags.includes('进字幕区'),
    )
    observations.push({
      index: Number(key),
      tries: attempts.length,
      initialConflict: rejected >= 0,
      selectedVersion: version,
      resolvedInLog: cleared,
      remaining: finalFlags,
      disposition: cleared
        ? 'inspect-frames-and-confirm'
        : rejected >= 0
          ? 'unresolved-or-unverified'
          : 'no-evidence',
    })
  }
  return {
    schema: 1,
    count: observations.length,
    leads: observations.filter((o) => o.resolvedInLog).length,
    observations,
  }
}
