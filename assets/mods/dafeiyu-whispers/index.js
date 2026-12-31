/*
 * dafeiyu-whispers —— 大肥鱼念叨
 *
 * 一只住在挂件旁边的大肥鱼（汐月）：每轮对话结束、余额见底、被戳的时候，
 * 在挂件上方冒个泡念叨两句。台词池写在设置里，一行一条，支持
 * {amount} / {tokens} / {balance} 占位符（这一轮没有对应数值的台词会被自动跳过）。
 *
 * 只用 MOD 公开契约：ctx.on / ctx.ui.mountOverlay / ctx.ui.schemaForm / ctx.settings。
 */
(function (root) {
  'use strict'

  var MOD_ID = 'dafeiyu-whispers'
  var STYLE_ID = 'dshwv-dfy-style'
  var CSS = [
    '.dshwv-dfy-bubble{position:fixed;right:12px;bottom:170px;z-index:10002;max-width:250px;box-sizing:border-box;padding:8px 12px 9px;border-radius:14px;background:#fff;color:#203170;border:1.5px solid #203170;box-shadow:0 6px 18px rgba(15,25,60,.18);font-size:12.5px;line-height:1.55;white-space:normal;word-break:break-word;pointer-events:none;user-select:none;-webkit-user-select:none;opacity:0;transform:translateY(6px) scale(.96);transition:opacity .18s ease,transform .22s cubic-bezier(.34,1.3,.6,1);color-scheme:light}',
    '.dshwv-dfy-bubble::after{content:"";position:absolute;right:26px;bottom:-8px;width:12px;height:12px;background:#fff;border-right:1.5px solid #203170;border-bottom:1.5px solid #203170;transform:rotate(45deg)}',
    '.dshwv-dfy-bubble.dshwv-dfy-show{opacity:1;transform:translateY(0) scale(1)}',
    '.dshwv-dfy-name{display:block;font-size:10px;font-weight:700;letter-spacing:.6px;color:#3b6fd8;margin-bottom:2px}',
    '.dshwv-dfy-text{display:block}',
    '.dshwv-dfy-preview{margin-top:8px}',
    '.dshwv-dfy-btn{font:inherit;font-size:12px;padding:4px 12px;border-radius:8px;border:1px solid rgba(32,49,112,.35);background:#fff;color:#203170;cursor:pointer}',
    '.dshwv-dfy-btn:hover{background:rgba(59,111,216,.08)}'
  ].join('')

  /* 当前激活会话的预览入口（renderSettings 里的「试一句」按钮用） */
  var live = null

  function ensureStyle() {
    try {
      if (document.getElementById(STYLE_ID)) return
      var s = document.createElement('style')
      s.id = STYLE_ID
      s.textContent = CSS
      ;(document.head || document.documentElement).appendChild(s)
    } catch (e) {}
  }

  function removeStyle() {
    try {
      var s = document.getElementById(STYLE_ID)
      if (s && s.parentNode) s.parentNode.removeChild(s)
    } catch (e) {}
  }

  function parseLines(raw) {
    return String(raw == null ? '' : raw).split(/\r?\n/)
      .map(function (s) { return s.trim() })
      .filter(function (s) { return s.length > 0 })
  }

  function fmtNum(n) {
    var v = Number(n)
    if (!isFinite(v)) return ''
    if (Math.abs(v) >= 100) return String(Math.round(v))
    return v.toFixed(2).replace(/\.?0+$/, '')
  }

  function fill(tpl, vars) {
    return tpl.replace(/\{(\w+)\}/g, function (m, k) {
      var v = vars[k]
      return (v === undefined || v === null) ? m : String(v)
    })
  }

  /* 只挑「占位符都有值」的台词；一条都不剩时退回整个池子（原样显示） */
  function pickLine(pool, vars) {
    var ok = []
    for (var i = 0; i < pool.length; i++) {
      var need = pool[i].match(/\{(\w+)\}/g) || []
      var good = true
      for (var j = 0; j < need.length; j++) {
        var k = need[j].slice(1, -1)
        if (vars[k] === undefined || vars[k] === null) { good = false; break }
      }
      if (good) ok.push(pool[i])
    }
    if (!ok.length) ok = pool
    return fill(ok[Math.floor(Math.random() * ok.length)], vars)
  }

  root.__DSHWhaleMods.define(MOD_ID, {
    setup: function (ctx) {
      ensureStyle()

      var bubble = document.createElement('div')
      bubble.className = 'dshwv-dfy-bubble'
      bubble.setAttribute('role', 'status')
      bubble.setAttribute('aria-live', 'polite')

      var nameEl = document.createElement('span')
      nameEl.className = 'dshwv-dfy-name'
      nameEl.textContent = '汐月'

      var textEl = document.createElement('span')
      textEl.className = 'dshwv-dfy-text'

      bubble.appendChild(nameEl)
      bubble.appendChild(textEl)

      var mounted = ctx.ui.mountOverlay(bubble, { layer: MOD_ID })
      if (!mounted) {
        /* 覆盖层容器不可用时退回 body，至少还能用 */
        try { (document.body || document.documentElement).appendChild(bubble) } catch (e) {}
      }

      var hideTimer = null

      function cfgNow() {
        var s = ctx.settings.get()
        return (s && typeof s === 'object') ? s : {}
      }

      function hide() {
        if (hideTimer) { try { ctx.clearTimeout(hideTimer) } catch (e) {} hideTimer = null }
        try { bubble.classList.remove('dshwv-dfy-show') } catch (e) {}
      }

      /* 贴在挂件正上方：跟着挂件当前的位置走 */
      function place() {
        var rect = null
        try {
          var rootEl = ctx.widget.getRoot()
          if (rootEl && rootEl.getBoundingClientRect) rect = rootEl.getBoundingClientRect()
        } catch (e) {}
        var vw = window.innerWidth || 1280
        var vh = window.innerHeight || 800
        if (rect && rect.width > 0 && rect.height > 0) {
          bubble.style.right = Math.max(8, Math.round(vw - rect.right) + 8) + 'px'
          bubble.style.bottom = Math.max(8, Math.round(vh - rect.top) + 12) + 'px'
        } else {
          bubble.style.right = '12px'
          bubble.style.bottom = '170px'
        }
      }

      function show(text) {
        if (!text) return
        textEl.textContent = text
        place()
        try { bubble.classList.add('dshwv-dfy-show') } catch (e) {}
        if (hideTimer) { try { ctx.clearTimeout(hideTimer) } catch (e) {} }
        var ms = Number(cfgNow().durationMs)
        if (!isFinite(ms) || ms < 500) ms = 4500
        hideTimer = ctx.setTimeout(hide, ms)
      }

      function say(vars) {
        var pool = parseLines(cfgNow().lines)
        if (!pool.length) return
        show(pickLine(pool, vars || {}))
      }

      /* 每轮对话结束 */
      ctx.on('turnEnd', function (d) {
        var chance = Number(cfgNow().chance)
        if (!isFinite(chance)) chance = 100
        if (Math.random() * 100 >= chance) return
        var vars = {}
        if (d && d.amount !== undefined && d.amount !== null) vars.amount = fmtNum(d.amount)
        if (d && d.tokens !== undefined && d.tokens !== null) vars.tokens = fmtNum(d.tokens)
        say(vars)
      })

      /* 余额见底时提醒一次，回血后再重置 */
      var lowWarned = false
      ctx.on('balance', function (d) {
        var limit = Number(cfgNow().lowBalance)
        if (!isFinite(limit) || limit <= 0) { lowWarned = false; return }
        var bal = d ? Number(d.balance) : NaN
        if (!isFinite(bal)) return
        if (bal < limit) {
          if (lowWarned) return
          lowWarned = true
          show('余额只剩 ' + fmtNum(bal) + ' 了，省着点用。')
        } else {
          lowWarned = false
        }
      })

      /* 被戳的时候也念叨一句（默认关） */
      ctx.on('press', function () {
        if (!cfgNow().onPress) return
        say({})
      })

      live = {
        ctx: ctx,
        preview: function () { say({ amount: '0.42', tokens: '1200', balance: '3.20' }) }
      }

      ctx.onDispose(function () {
        hide()
        if (live && live.ctx === ctx) live = null
        try { if (bubble.parentNode) bubble.parentNode.removeChild(bubble) } catch (e) {}
        removeStyle()
      })
    },

    renderSettings: function (container, ctx) {
      var form = null
      try { form = ctx.ui.schemaForm(container) } catch (e) {}

      var wrap = document.createElement('div')
      wrap.className = 'dshwv-dfy-preview'
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'dshwv-dfy-btn'
      btn.textContent = '试一句'
      btn.onclick = function () {
        if (live && typeof live.preview === 'function') live.preview()
      }
      wrap.appendChild(btn)
      container.appendChild(wrap)

      return function () {
        try { if (wrap.parentNode) wrap.parentNode.removeChild(wrap) } catch (e) {}
        try { if (typeof form === 'function') form() } catch (e) {}
      }
    }
  })
})(window)
