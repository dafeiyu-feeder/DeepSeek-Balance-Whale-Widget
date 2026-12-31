#!/usr/bin/env node
/**
 * 独立预览服务器 —— 不装 DSH 也能看小鲸鱼挂件（以及自己写的 MOD）。
 *
 * 它做了三件事：
 *   1. 把仓库 assets/ 当成 /dsh-whale/ 的静态目录（widget.js、asset/*、image.png…）
 *   2. 复刻宿主扫描 assets/mods/*\/mod.json → GET /dsh-whale/mods.json
 *   3. 给内核的各类 *.json 接口一个「空但合法」的桩（余额、账本等）
 *
 * 用法： node demo/server.mjs [port]
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const ASSETS = path.join(ROOT, 'assets')
const DEMO = path.join(ROOT, 'demo')
const STATE_DIR = path.join(DEMO, '.state')
const SIZE_FILE = path.join(STATE_DIR, 'size.json')
const PORT = Number(process.argv[2] || 8787)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(code, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' })
  res.end(body)
}

function sendFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(buf)
  })
}

/* —— 复刻 lib/index.js 的 mods.json 扫描 —— */
const MOD_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const ENTRY_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*\.js$/

function scanMods() {
  const modsDir = path.join(ASSETS, 'mods')
  let dirs = []
  try {
    dirs = fs.readdirSync(modsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b))
  } catch { return [] }
  const out = []
  for (const id of dirs) {
    if (!MOD_ID_RE.test(id)) continue
    const dir = path.join(modsDir, id)
    let meta
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, 'mod.json'), 'utf8'))
    } catch { continue }
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) continue
    let entry = typeof meta.entry === 'string' ? meta.entry : 'index.js'
    if (!ENTRY_RE.test(entry) || entry.includes('..') || entry.includes('\\')) continue
    const item = { ...meta, id, file: `${id}/${entry}` }
    delete item.entry
    if (typeof item.image === 'string' && item.image && !/^data:image\//.test(item.image) && !/^https?:\/\//.test(item.image)) {
      if (/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(item.image) && !item.image.includes('..')) item.image = `${id}/${item.image}`
      else delete item.image
    }
    out.push(item)
  }
  out.sort((a, b) => (Number(a.order) || 100) - (Number(b.order) || 100) || a.id.localeCompare(b.id))
  return out
}

const DEFAULT_SIZE = { mods: { enabled: { 'desktop-mode': false, 'dafeiyu-whispers': true } } }

function readSize() {
  try { return JSON.parse(fs.readFileSync(SIZE_FILE, 'utf8')) } catch { return DEFAULT_SIZE }
}

const now = Date.now()
const STUBS = {
  'balance.json': () => ({
    ok: true,
    totalBalance: 42.5,
    currency: 'CNY',
    todayUsage: 1.23,
    todayUsageCurrency: 'CNY',
    bonusBalance: 12.5,
    rechargeBalance: 30,
    usageLabel: '本地估算',
    isPeak: false,
    version: '0.5.0-preview',
    versionLabel: 'v0.5.0 · 预览桩',
  }),
  'roles.json': () => ({ ok: true, roles: [{ id: 'default', name: '小鲸鱼(冬装)', pinned: true, createdAt: 0 }] }),
  'bubble.json': () => ({ ok: true, bubble: {} }),
  'audio.json': () => ({ ok: true }),
  'bubble-imgs.json': () => ({ ok: true, images: [] }),
  'usage-settings.json': () => ({ ok: true, settings: {} }),
  'usage-records.json': () => ({ ok: true, records: [] }),
  'token-usage.json': () => ({ ok: true, today: { total: 0, amount: 0 }, lastTurn: null }),
  'api-models.json': () => ({ ok: true, models: [] }),
  'about.json': () => ({ ok: true, name: 'dsh-whale-widget', version: '0.5.0', preview: true }),
  'update-check.json': () => ({ ok: true, latest: '0.5.0' }),
  'wait.json': () => ({ ok: true, pending: false }),
  'last-turn.json': () => ({ ok: true, turn: 0 }),
  'role-combo.json': () => ({ ok: true, combos: {} }),
  'role-expression.json': () => ({ ok: true }),
  'mods-folder.json': () => ({ ok: true, path: path.join(ASSETS, 'mods') }),
  'roles-folder.json': () => ({ ok: true, path: '' }),
  'usage-archive.json': () => ({ ok: true }),
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  const p = decodeURIComponent(url.pathname)

  if (p === '/' || p === '/index.html') return sendFile(res, path.join(DEMO, 'standalone.html'))

  if (p.startsWith('/dsh-whale/')) {
    const rest = p.slice('/dsh-whale/'.length)
    if (rest === 'mods.json') return sendJson(res, 200, { ok: true, mods: scanMods() })
    if (rest === 'size.json') {
      if (req.method === 'PUT' || req.method === 'POST') {
        let body = ''
        req.on('data', (c) => { body += c })
        req.on('end', () => {
          try {
            fs.mkdirSync(STATE_DIR, { recursive: true })
            let next = {}
            try { next = JSON.parse(body || '{}') } catch {}
            /* 内核保存外观设置时会整份覆盖；把 MOD 开关这份演示配置保住 */
            if (!next.mods) next.mods = (readSize().mods) || DEFAULT_SIZE.mods
            fs.writeFileSync(SIZE_FILE, JSON.stringify(next))
            sendJson(res, 200, { ok: true })
          } catch (e) { sendJson(res, 500, { ok: false, error: String(e && e.message || e) }) }
        })
        return
      }
      return sendJson(res, 200, readSize())
    }
    if (STUBS[rest]) return sendJson(res, 200, STUBS[rest]())
    if (rest === 'widget.js') return sendFile(res, path.join(ASSETS, 'whale-widget.js'))
    if (rest === 'image.png') return sendFile(res, path.join(ASSETS, 'whale-winter.png'))
    if (rest === 'rua.gif') return sendFile(res, path.join(ASSETS, 'rua.gif'))
    if (rest.startsWith('asset/')) {
      const rel = rest.slice('asset/'.length)
      const file = path.resolve(ASSETS, rel)
      if (!file.startsWith(ASSETS + path.sep)) { res.writeHead(403); res.end('forbidden'); return }
      return sendFile(res, file)
    }
    return sendJson(res, 404, { ok: false, error: 'no stub for ' + rest })
  }

  if (p.startsWith('/demo/')) {
    const file = path.resolve(DEMO, p.slice('/demo/'.length))
    if (!file.startsWith(DEMO + path.sep)) { res.writeHead(403); res.end('forbidden'); return }
    return sendFile(res, file)
  }

  res.writeHead(404); res.end('not found')
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[dafeiyu demo] http://127.0.0.1:${PORT}/  (assets → ${ASSETS})`)
})
