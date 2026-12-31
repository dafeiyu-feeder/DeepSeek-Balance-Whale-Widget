# 大肥鱼念叨 · dafeiyu-whispers

一只住在挂件旁边的大肥鱼（汐月）。不抢泡泡框，只在挂件头顶单独冒一个小泡，念叨两句。

## 什么时候说话

| 触发 | 事件 | 说明 |
| --- | --- | --- |
| 每轮对话结束 | `turnEnd` | 按「每轮冒泡概率」随机挑一条台词；`{amount}` 取本轮花费 |
| 余额见底 | `balance` | 余额低于「提醒阈值」时提醒一次；回血之后才重新计数 |
| 被戳一下 | `press` | 默认关，要在设置里打开「被戳的时候也念叨一句」 |

## 设置项（`mod.json` 的 `settingsSchema`）

| key | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `chance` | range 0–100 | 100 | 每轮冒泡概率 |
| `durationMs` | number | 4500 | 泡泡停留多久自动收起 |
| `onPress` | boolean | false | 被戳时也说话 |
| `lowBalance` | number | 5 | 余额提醒阈值（元），0 = 关闭 |
| `lines` | textarea | 见 `mod.json` | 台词池，一行一条 |

占位符：`{amount}`（本轮花费）、`{tokens}`（本轮 token，事件里没有就跳过这条）、`{balance}`。
某条台词引用的占位符当前没有值时，这条会被跳过（不会把 `{tokens}` 原样显示出来）。

## 实现

- 只用公开的 MOD 契约：`ctx.on` / `ctx.ui.mountOverlay` / `ctx.ui.schemaForm` / `ctx.settings` / `ctx.widget.getRoot`
- 泡泡用 `ctx.ui.mountOverlay(el, { layer: 'dafeiyu-whispers' })` 挂载，`position:fixed; z-index:10002`，
  每次显示前用 `ctx.widget.getRoot().getBoundingClientRect()` 把自己贴到挂件正上方
- `renderSettings` 在自动表单下面加了一个「试一句」按钮，方便调台词和停留时间

## 默认关闭

`defaultEnabled: false` —— 遵循 MOD「默认全关」约定，在 DSH 的「MOD 管理」里手动启用即可。
