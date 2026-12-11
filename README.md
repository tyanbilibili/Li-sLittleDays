# 《它的小日子》

一款移动端优先的陪伴养成游戏。小栗是一只拥有自己生活的小刺猬，玩家负责收拾行囊、照料院子、布置家具，等待它从旅途中寄回明信片和小礼物。

## 运行

```powershell
python -m http.server 8090 --bind 127.0.0.1
```

打开 `http://127.0.0.1:8090/`。

快速体验出行闭环时打开 `http://127.0.0.1:8090/?fast=1`。

## 当前功能

| 系统 | 状态 | 说明 |
|---|---|---|
| 一瞥主界面 | ✅ | 场景、角色动作和生活文案组成的首页 |
| 场景 | ✅ | 家中、院子、商店、信箱、回忆册 |
| 榛果经济 | ✅ | 院子收获、出行带回、商店消费 |
| 行囊与出行 | ✅ | 便当、道具、护身符决定旅途结果，现有九个目的地；出门途中可为下次旅程预备桌上物品 |
| 明信片与信箱 | ✅ | 途中投递、归来便签、包裹附件；页面刷新后会继续结算出行 |
| 家具装潢 | ✅ | 家具购买、摆放、收起和场景内互动 |
| 小栗动作 | ✅ | 行走、坐下、睡觉、阅读、写生和张望 |
| 访客系统 | ✅ | 鸟屋触发访客，可用旅途纪念品招待并获得回礼 |
| 季节与昼夜 | ✅ | 根据本地时间显示春夏秋冬和清晨、白天、傍晚、夜里氛围 |
| 回忆册 | ✅ | 明信片归档、备注、访客记录和 PNG 长图导出 |
| 留点什么 / 说句话 | ✅ | 留礼物、预制回应和自定义留言 |

## 目录

```text
index.html                 页面入口
content/demo.json          场景、物品、目的地、访客和文案
src/main.js                初始化和模块装配
src/core/store.js          状态、存档和动作处理
src/core/util.js           DOM、提示和通用工具
src/game/journey.js        出行计算
src/game/lifescript.js     生活剧本和动作映射
src/game/season.js         季节和昼夜氛围
src/ui/stage.js            舞台、场景和角色
src/ui/actor.js            小栗动作状态机
src/ui/yard.js             榛果收获
src/ui/pack.js             行囊准备
src/ui/shop.js             商店
src/ui/decor.js            家具和访客
src/ui/journey.js          出行界面和时间推进
src/ui/mailbox.js          信箱
src/ui/memorybook.js       回忆册和长图导出
src/ui/interact.js         留礼物和说话
src/styles/main.css        全部样式和动画
tests/verify-demo.cjs      完整闭环冒烟测试
tests/verify-visitor.cjs   访客流程测试
tests/verify-migration.cjs 旧存档升级测试
tests/verify-recovery.cjs  刷新页面后的出行恢复测试
tests/verify-content.cjs   内容表与插画资源检查
```

## 测试

需要可用的 Playwright 和 Chromium。

```powershell
node tests/verify-demo.cjs
node tests/verify-visitor.cjs
node tests/verify-migration.cjs
node tests/verify-recovery.cjs
node tests/verify-content.cjs
```

测试会覆盖出行、明信片、回忆册、长图导出、商店、家具、护身符和访客招待。

## 设计约束

- 小栗拥有平行的生活，玩家通过痕迹了解它的日常。
- 行囊表达心意，便当和道具影响旅途内容。
- 回忆册收藏故事，不使用排行榜、签到、战力和强制任务。
- 琥珀只通过游戏内容获得，不提供充值或兑换入口。
- 所有核心内容集中在 `content/demo.json`，代码负责规则和表现。

## 后续内容

- 增加季节限定内容与节日事件。
- 为回忆册补充封面、章节主题和更多分享版式。
- 保持 AI 文案功能在预制内容之后再评估。

