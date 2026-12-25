# 花间 · 专注花园（PlantApp）

一个可自部署的休闲花园种植网页：植物按现实时间约 10 倍速自动生长，园丁「阿禾」自动照料，
你只需要赏花、挑选物种，以及用专注番茄钟换来新的种子与花色。

- 1,972 个植物物种 / 栽培品种，程序化自绘扁平插画（40+ 花型与作物子模板）
- 真实日期驱动的天气（10 种）、四季变化与花园昼夜（清晨 / 白天 / 傍晚 / 夜晚）影响生长、变异率
- 温室 4 级升级、4 种化肥、园丁自动照料
- 10 种花色性状变异 + 本色收集
- 植物可改名、收藏与锁定，每日小任务（赏花 / 采收 / 专注）可领取阳光
- 移动端专注番茄钟（Forest 式守护种子），完成奖励种子包、化肥与阳光；长专注获得连击保护卡
- 中文界面，PWA 可安装、离线应用外壳
- SQLite（Drizzle ORM + better-sqlite3）持久化，存档 JSON 导出 / 导入、每日自动备份、可选访问口令

> 植物数据来自 Wind River Greens Plant Variety Database（CC BY 4.0），署名见页面底部与文末。

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | SvelteKit 3 + Svelte 5（runes） |
| 构建 | Vite 8 |
| 语言 | TypeScript 7（严格模式） |
| 样式 | TailwindCSS 4 + 自定义设计令牌（`src/app.css`） |
| PWA | `@vite-pwa/sveltekit` 2 |
| 服务端 | `@sveltejs/adapter-node`（单进程 Node） |
| 数据 | Drizzle ORM + better-sqlite3（`data/plantapp.db`，WAL） |
| 测试 | Vitest |
| 部署 | Docker 多阶段构建，运行镜像基于 `docker.io/library/debian:trixie-slim` |

## 本地开发

需要 Node.js 26+、npm。

```bash
npm install          # 安装依赖
npm run data         # 可选：从 .consult 的 CSV 重新生成 src/lib/data/*.json
npm run dev          # 开发服务器 http://localhost:5173
npm test             # 核心引擎、迁移与插画测试（44 项）
npm run check        # svelte-check 类型检查
npm run build        # 生产构建 -> build/
npm start            # 运行生产构建（默认 http://localhost:3000）
```

> `npm run data` 依赖 `.consult/plant-variety-database/data/*.csv`。仓库已包含生成好的
> `src/lib/data/species-index.json`、`species-detail.json`、`db-meta.json`，只运行应用时不需要该目录。
> 构建脚本会为重复 slug 追加类别后缀、按 `variety_id` 关联日历/伴生/营养/来源，并把株高、株距、土壤翻译为中文。

### 常用脚本

| 命令 | 作用 |
|---|---|
| `npm run data` | 重新生成物种索引、详情与元信息 |
| `npm run refs -- --slug knock-out-rose` | 用真实 Chromium 慢速抓取 PPBC 参考图（默认约 12 秒间隔，可选 `--dry-run`） |
| `npm run icons` | 使用 `sharp` 重新生成 PWA 图标 |
| `npm run check` | `svelte-kit sync` + `svelte-check` |
| `npm test` | 运行单元测试 |
| `npm run build:image` | 构建 Docker 镜像（等价 `bash scripts/build-image.sh`） |
| `npm run deploy -- 0.1.0` | 构建并部署到远端（等价 `bash scripts/deploy-server.sh 0.1.0`） |

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DATA_DIR` | `./data`（容器内 `/app/data`） | SQLite 数据目录；旧版 `garden.json` 会自动迁移 |
| `PLANT_TIME_SCALE` | `10` | 花园时间倍速（现实 1 天 ≈ 花园 10 天） |
| `PORT` | `3000`（容器内） | adapter-node 监听端口 |
| `HOST` | `0.0.0.0`（容器内） | 监听地址 |
| `TZ` | `Asia/Shanghai` | 影响季节、天气与专注跨天统计 |
| `PLANTAPP_PASSCODE` | 空（关闭） | 可选访问口令；设置后页面与 API 需先输入口令，Cookie 会话 30 天 |

## 数据与备份

- 数据库文件：`data/plantapp.db`（WAL 模式，同目录会有 `-wal` / `-shm` 文件）。
- 表：`meta`（数据版本）、`garden_state`（`id = 1` 单行 JSON 存档）、`species`（1,972 个物种的检索列与完整 JSON）。
- 启动时若 `src/lib/data/db-meta.json` 的 `generatedAt` 变化，会自动重建 `species` 表；存档数据不受影响。
- 自动备份：每天首次写入存档时通过 SQLite `VACUUM INTO` 在 `data/backups/` 生成 `plantapp-YYYY-MM-DD.db`，自动保留最近 7 份。
- 手动备份：温室页可「导出存档 JSON」；也可停服后复制 `data/` 目录。导入存档会先校验并自动迁移旧版本，再整份替换当前花园。
- 存档版本：当前为 v2；旧版 v1 存档在读取或导入时会自动补齐昵称 / 收藏 / 锁定、连击保护卡与每日任务字段。
- Docker 部署时，数据保存在远端 `$REMOTE_DIR/data/`（默认 `/home/dpanel/compose/plantapp/data/`）。

## PWA

生产构建会生成 `manifest.webmanifest`、`sw.js`，并预缓存页面外壳、图标与离线页。
在浏览器（建议 HTTPS 或 localhost）打开后，可通过浏览器菜单或温室页的「安装到主屏」提示安装。
离线时可打开外壳页面并显示上一份缓存的花园画面；写操作（种植、施肥、专注结算等）需要恢复网络后重试。

## Docker 与部署

### 本地构建镜像

```bash
bash scripts/build-image.sh          # 构建 plantapp:<VERSION> 与 plantapp:latest
bash scripts/build-image.sh --gzip   # 额外导出 plantapp-<VERSION>.tar.gz
```

`VERSION` 来自仓库根目录的 `VERSION` 文件（当前 `0.1.0`）。镜像以 `debian:trixie-slim` 运行，
入口脚本会把挂载的 `/app/data` 权限修正为 UID 1000 后降权运行 Node。

### 本地 docker compose

```bash
cp .env.example .env
docker compose up -d
# 打开 http://localhost:13100
```

默认将主机 `13100` 映射到容器 `3000`，数据保存在 `./data`。可在 `.env` 中修改
`PLANTAPP_VERSION`、`PLANTAPP_PORT`、`PLANT_TIME_SCALE`、`TZ` 与可选的 `PLANTAPP_PASSCODE`。

### 一键部署到远端服务器

参考 `opptrix-new` 的部署流程，提供更简单的版本：

```bash
bash scripts/deploy-server.sh 0.1.0
```

脚本会：

1. 写入 `VERSION` 并生成本地 `.env`（compose 变量）；
2. 调用 `scripts/build-image.sh --gzip` 构建并导出镜像包；
3. 通过 `scp` 上传镜像包、`.env`、`docker-compose.yml`；
4. 校验本地 / 远端 md5，不一致自动重传（默认最多 5 次）；
5. 远端 `gunzip -c | docker load` 加载镜像；
6. 远端 `docker compose up -d --remove-orphans` 更新容器，并清理远端镜像包。

默认远端为 `pve-docker`、目录 `/home/dpanel/compose/plantapp`，可用环境变量覆盖：

```bash
DEPLOY_REMOTE=my-server DEPLOY_REMOTE_DIR=/srv/plantapp \
PLANTAPP_PORT=13100 PLANT_TIME_SCALE=10 PLANTAPP_PASSCODE=my-secret TZ=Asia/Shanghai \
bash scripts/deploy-server.sh 0.1.0
```

前置要求：本地有 `docker`、`ssh`、`scp`、`md5sum`；远端有 `docker`、`docker compose`、`gunzip`、`md5sum`。

## 目录结构

```
src/
  app.css                 设计令牌、季节主题、动效
  app.html                HTML 外壳（中文、PWA meta）
  lib/
    art/plant.ts          程序化植物 SVG 渲染器（16 类原型、40+ 花型/作物子模板、阶段/花色/季节）
    client/state.svelte.ts 前端 runes 状态单例
    components/           植物、园丁、温室、天气、奖励弹窗等 Svelte 组件
    data/                 构建生成的物种 JSON（index / detail / meta）
    game/                 纯逻辑引擎、存档迁移、天气、配置与单元测试
    server/               Drizzle schema、SQLite 初始化、状态查询、口令会话
    types.ts              共享类型
  routes/
    +page.svelte          花园
    codex/                物种图鉴
    species/[slug]/       物种档案
    focus/                专注番茄钟
    greenhouse/           温室、存档导入导出与设置
    login/                可选访问口令登录页
    api/                  REST 接口
  hooks.server.ts         可选的访问口令保护钩子
scripts/
  build-plants.mjs        从 CSV 生成物种数据
  fetch-ppbc-refs.mjs     用真实浏览器慢速抓取 PPBC 参考图（仅本地参考）
  build-icons.mjs         生成 PWA 图标
  build-image.sh          构建 / 导出镜像
  deploy-server.sh        快速部署到远端
docker/entrypoint.sh      容器入口（权限修正 + 降权）
Dockerfile / docker-compose.yml
docs/DESIGN.md            设计概念、数值与架构
docs/TODO.md              任务清单与后续想法
```

## 数据来源与署名

植物品种数据来自 **Wind River Greens Plant Variety Database**（<https://plants.windrivergreens.com>），
按 [Creative Commons Attribution 4.0 International（CC BY 4.0）](https://creativecommons.org/licenses/by/4.0/) 许可使用。
我们对其进行了中文化、结构化与游戏化加工；物种详情页保留原始描述、来源链接与英文原文折叠展示，
温室「关于」区域展示完整署名。营养数据来自 USDA FoodData Central，日历与伴生数据来自同一数据库。

原始署名：

> Plant variety data from Wind River Greens Plant Database (CC BY 4.0).

## 插画参考与重绘

部分花型与作物形态通过真实 Chromium 查询 [PPBC 中国植物图像库](https://ppbc.iplant.cn/) 的照片后人工校对重绘：
月季、百日草、万寿菊、鸡冠花、金鱼草、洋桔梗、紫罗兰、大丽花、芍药、石竹、香豌豆、向日葵、
韭菜、细香葱、西瓜、番茄、黄瓜、龟背竹、石莲花、薰衣草、野草莓、玉米、虞美人、旱金莲、绣球、狼尾草、红槲栎等。
参考图仅作为本地研究资料保存在 `.consult/ppbc-refs/`，不进入构建产物；PPBC 图片版权归原作者所有。
抓取脚本默认每次页面请求间隔约 12 秒并带随机抖动，并持久化最近请求时间，避免频率过快。

```bash
npm run refs -- --slug knock-out-rose --slug sugar-baby-watermelon
npm run refs -- --query "月季" --dry-run
npm run refs -- --category rose --limit 20
```

## 已知限制

- 1,972 个物种采用「类别原型 + 学名/形态子类型 + 颜色 + 随机种子」的程序化插画；已补充 40 余种花型与作物子模板，但同原型轮廓仍相近。
- `.consult/ppbc-refs/` 只覆盖用于校对形态的代表物种，未覆盖全部物种；可继续用 `npm run refs` 慢速补全。
- 物种描述、伴生原因、抗病性等原始长文本仍为英文，仅在详情页折叠展示。
- 离线较久时按当前天气与季节一次性结算，不逐日回放历史天气。
- 专注完成依赖服务端时间校验，单用户自部署场景不做防作弊加固。
- 访问口令是单一口令的轻量保护，不是多用户账户系统；忘记口令可在服务器上修改 `PLANTAPP_PASSCODE` 后重启。

更多设计与后续计划见 [`docs/DESIGN.md`](docs/DESIGN.md) 与 [`docs/TODO.md`](docs/TODO.md)。
