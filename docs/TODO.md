# 花间 · 任务清单与续作说明

本文件用于跨会话继续深化优化。每完成一项请勾选，并在“实现备注”补充关键文件路径。

## 当前进度

- [x] 技术栈初始化：SvelteKit 3 / Vite 8 / TypeScript 7 / TailwindCSS 4 / PWA
- [x] 数据库构建脚本 `scripts/build-plants.mjs`（1,972 物种、中文名、颜色、视觉原型、稀有度）
  - 已处理 16 行跨类别重复 slug：追加类别后缀，唯一 slug 1,972 个
  - 日历 / 伴生 / 营养 / 来源改为按 `variety_id` 关联
  - 株高 / 株距 / 土壤翻译为中文公制描述（`heightZh` / `spacingZh` / `soilZh`）
- [x] 核心引擎 `src/lib/game/engine.ts`（生长、天气、季节、温室、园丁、化肥、变异、专注、采收）
- [x] 服务端存储：Drizzle ORM + better-sqlite3（`src/lib/server/schema.ts`、`db.ts`、`store.ts`）
  - `data/plantapp.db`：`meta` / `garden_state` / `species` 三表，WAL 模式
  - 支持旧版 `garden.json` 自动迁移；物种数据版本变化时自动重灌
- [x] 全部 API 路由（花园、专注、温室、园丁、图鉴、重置、健康检查）
- [x] PlantArt 程序化 SVG 渲染器（`src/lib/art/plant.ts`，16 类原型、40+ 花型/作物子模板、阶段、花色变异、季节）
- [x] PPBC 参考图抓取脚本 `scripts/fetch-ppbc-refs.mjs`（真实 Chromium + 12 秒限速，已抓取 27 个代表物种用于形态校对）
- [x] 园丁 / 温室 / 天气 / 图标等插图组件
- [x] 前端状态仓库与布局（`src/lib/client/state.svelte.ts`、导航、PWA 安装、离线提示、奖励弹窗）
- [x] 花园页 `/`（花圃、天气 7 日预报、园丁、日志、种植 / 施肥 / 采收、温室升级）
- [x] 物种图鉴 `/codex`（SQLite 搜索、筛选、排序、分页）
- [x] 物种详情 `/species/[slug]`（中文性状、花色变异、种植日历、伴生、营养、来源、直接种植）
- [x] 专注番茄钟 `/focus`（守护种子、奖励梯度、连续天数、7 日统计、历史）
- [x] 温室与设置 `/greenhouse`（升级、园丁、化肥、花色图鉴、PWA 安装、重置与关于）
- [x] PWA 图标、manifest、Service Worker、离线策略与 `offline.html`
- [x] Dockerfile（`debian:trixie-slim` 运行镜像）、`docker-compose.yml`、`scripts/build-image.sh`、`scripts/deploy-server.sh`
- [x] README 与 CC BY 4.0 署名
- [x] Vitest 核心引擎、迁移与插画测试（2 文件 / 44 项）
- [x] `npm run check`（0 errors / 0 warnings）、`npm run build`、接口冒烟与页面截图检查
- [x] 植物改名 / 收藏 / 锁定、每日小任务、连击保护卡
- [x] 花园昼夜变化（清晨 / 白天 / 傍晚 / 夜晚）与夜晚萤火虫
- [x] 存档版本迁移（v1 → v2）、JSON 导出 / 导入、每日自动备份（保留 7 份）
- [x] 可选访问口令 `PLANTAPP_PASSCODE` 与 Cookie 会话
- [x] 清理 Svelte 5 弃用警告与可访问性警告（0 warnings）
- [x] 本地 Docker 构建与容器运行验证（镜像构建成功；容器内 `/api/health` 正常、`/api/species` 1,972、首页 200，入口脚本确认降权至 UID 1000）
- [ ] 首次实际执行远端部署 `scripts/deploy-server.sh <版本号>`

## 会话续作提示

1. 先读 `docs/DESIGN.md` 了解系统数值与文件布局。
2. 若修改数据库字段，重新运行 `npm run data`；生成文件在 `src/lib/data/`，重启服务后 SQLite `species` 表会自动重灌。
3. 纯逻辑优先放 `src/lib/game/`，不要在其中引入 Node IO；这样能直接被 Vitest 覆盖。
4. 前端状态统一走 `src/lib/client/state.svelte.ts` 的 `app` 单例，页面只读 `app.view`。
5. 服务端持久化在 `src/lib/server/db.ts`：表结构在 `schema.ts`；业务写在 `store.ts`。
6. 运行验证：`npm test`、`npm run check`、`npm run build`、`node build` 后用 curl 冒烟。
7. 部署前本地 Docker 构建测试：`bash scripts/build-image.sh`；导出镜像：`bash scripts/build-image.sh --gzip`。
8. 一键部署：`bash scripts/deploy-server.sh <版本号>`（默认远端 `pve-docker`，目录 `/home/dpanel/compose/plantapp`）。

## 后续优化想法

### 玩法
- [x] 支持手动给植物改名 / 收藏 / 锁定，避免误清理
- [x] 连击保护卡（完成一次长专注获得，可抵消一次断签）
- [ ] 专注时选择“守护花种”稀有度倾向或收藏物种
- [x] 每日小任务（赏花、采收、完成一次专注）给少量阳光
- [ ] 季节限定种子池与节日主题背景
- [ ] 杂交 / 授粉：同种两株不同变异可培育新花色
- [ ] 多档生长倍速设置（环境变量之外的前端切换，需服务端支持）

### 视觉
- [x] 为花卉与作物补充更精细的 `sub` 模板，并改为按学名属名归类花型（修复百日草/鸡冠花/金鱼草等被误画成月季）
  - 新增：zinnia、celosia_crest/plume、snapdragon、stock、eustoma、marigold、dahlia、peony、dianthus、sweetpea、strawflower、globe、umbel、trumpet、nasturtium、iris、columbine、trillium、thistle、bleedingheart、hydrangea、foxglove 等
  - 重绘月季（层叠花瓣 + 锯齿复叶 + 皮刺）、葱蒜（韭菜/细香葱/洋葱/大蒜/观赏葱）、西瓜与甜瓜（裂叶 + 卷须 + 条纹/网纹果）、番茄（羽状复叶 + 星形花 + 果穗）、草莓、香草伞形花序等
  - 修复源 CSV 中的明显错配（Chocolate Mint→Mentha、Red Oak→Quercus rubra、Desert Rose→Adenium obesum 等）
- [ ] 继续用 `npm run refs` 慢速补全其余代表物种的 PPBC 参考图与物种级细节
- [x] 花园昼夜变化（清晨 / 白天 / 傍晚 / 夜晚）与萤火虫粒子
- [ ] 天气过渡动画与雷雨音效（可开关）
- [ ] 生成分享卡片（植物 + 花色 + 专注时长）

### 工程
- [x] 状态版本迁移函数（当前 v2；v1 自动补昵称 / 保护卡 / 每日任务）
- [x] 存档导出 / 导入（JSON，支持旧版自动迁移）
- [x] 可选访问口令（环境变量 `PLANTAPP_PASSCODE`）与简单会话 Cookie
- [x] 每日自动备份 `data/plantapp.db`（保留最近 7 份）
- [x] 清理 Svelte 5 弃用警告（`class:`、`{@const}`、`state_referenced_locally`）与可访问性警告
- [ ] Playwright 冒烟测试与截图对比
- [ ] 多语言（暂时中文优先，不引入 i18n 框架）

## 实现备注

- 植物管理与每日任务：`src/lib/game/engine.ts`（`updatePlant` / `markDailyVisit` / `claimDailyTasks`）、`src/lib/types.ts`、`src/routes/+page.svelte`、`src/routes/api/garden/update`、`src/routes/api/garden/visit`、`src/routes/api/daily/claim`。
- 连击保护卡：`src/lib/game/config.ts`（`FOCUS_PROTECTION_*`）、`src/lib/game/engine.ts`（`completeFocus`）、`src/routes/focus/+page.svelte`、`src/lib/components/RewardModal.svelte`。
- 状态迁移与存档：`src/lib/game/migrate.ts`、`src/lib/server/store.ts`（`exportSave` / `actImportSave`）、`src/routes/api/save/*`、`src/routes/greenhouse/+page.svelte`。
- 每日备份：`src/lib/server/db.ts`（`runDailyBackup`，`VACUUM INTO` 到 `data/backups/`）。
- 访问口令：`src/lib/server/auth.ts`、`src/hooks.server.ts`、`src/routes/login/*`、`src/routes/api/auth/*`、`.env.example`、`docker-compose.yml`、`scripts/deploy-server.sh`。
- 昼夜与萤火虫：`src/routes/+page.svelte`（`data-phase`）、`src/lib/components/WeatherEffects.svelte`（`phase` 属性）。
- 警告清理：所有页面移除 `class:` / `{@const}`，弹窗补齐 `tabindex` 与 Escape 键处理，初始状态改为 `$derived` 覆盖值等；`npm run check` 为 0 errors / 0 warnings。

## 已知限制

- 1,972 个物种没有逐一手绘，使用“类别原型 + 学名/形态子类型 + 颜色 + 随机种子”的程序化插画；
  已补充 40 余种花型与作物子模板，但同原型植物轮廓仍相近。
- PPBC 参考图只保存在本地 `.consult/ppbc-refs/`（已抓取 27 个代表物种），版权归原作者，不随应用分发；
  其余物种可继续用 `npm run refs` 慢速补全。
- 访问口令为单用户单口令的轻量保护，不是多用户账户系统；存档导入会整份覆盖当前花园，导入前请先导出备份。
- 每日自动备份在当天首次写入存档时触发；若整天未访问或服务未启动，则当天不会生成备份。
- 物种描述、伴生原因、抗病性等原始长文本仍是英文，界面默认不突出展示，仅在详情页折叠。
- 少量 CSV 中的株距 / 株高字段本身是异常文本（如 `<UNKNOWN>`、发音标注），中文翻译会回退为通用描述。
- 生长速率在离线较久时按“当前天气与季节”一次性结算，不逐日回放历史天气。
- 专注完成依赖服务端时间校验；单用户自部署场景下不做防作弊加固。
