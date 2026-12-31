# demo/ —— 不装 DSH 也能看小鲸鱼

一个 ~180 行的桩服务器 + 一页 HTML，把 `assets/whale-widget.js` 内核直接挂起来。
用来调试 MOD、看效果、截图，不用真的装 DSH。

```bash
node demo/server.mjs 8787
# 打开 http://127.0.0.1:8787/
```

右侧控制台可以模拟事件：

| 按钮 | 事件 | 对应 MOD 行为 |
| --- | --- | --- |
| 模拟一轮对话结束 | `turnEnd` | 大肥鱼念叨：随机抽一条台词 |
| 模拟被戳一下 | `press` | 大肥鱼念叨：需要在设置里打开「被戳时也念叨」 |
| 模拟余额见底 | `balance` | 大肥鱼念叨：余额低于阈值提醒一次 |
| 挂载 MOD 设置 | — | 调 `runtime.mountSettings('dafeiyu-whispers', el)`，看自动表单 + 「试一句」 |

也可以用 URL 参数自动演示（方便截图）：

```
/?auto=turn        # 载入 0.9s 后发 turnEnd
/?auto=balance
/?auto=press
/?auto=settings    # 挂载设置表单并点一次「试一句」
&delay=1200        # 改延迟
```

## 服务器干了什么

- `/dsh-whale/asset/*` → `assets/*`（`whale-mods.js`、`mods/*/index.js`…）
- `/dsh-whale/widget.js` → `assets/whale-widget.js`
- `/dsh-whale/mods.json` → 现场扫描 `assets/mods/*/mod.json`（复刻宿主 `lib/index.js` 的规则）
- `/dsh-whale/size.json` → 读写 `demo/.state/size.json`（默认启用 `dafeiyu-whispers`、关掉 `desktop-mode`）
- 其余 `*.json`（余额、账本、角色…）→ 空但合法的桩

## 截图

- `screenshots/turn-end.png` —— 每轮结束冒泡
- `screenshots/low-balance.png` —— 余额见底提醒
- `screenshots/settings.png` —— MOD 设置表单 + 「试一句」
