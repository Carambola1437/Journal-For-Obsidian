# Apple Journal for Obsidian

Obsidian 中的 **Apple Journal 风格日记**。把 Markdown 笔记变成温暖、书本般的日记：每日写作流、月历、那年今日、照片墙，以及天气和地点小细节。全部保存在本地 Vault 中。

> 基于优秀的 [Journal-For-Obsidian](https://github.com/Lam-L/ObJournal) 项目。

**语言：** [English](README.md) · [简体中文](README-zh_cn.md) · [日本語](README-ja.md) · [繁體中文](README-zh_tw.md)

[![通过 BRAT 安装](https://img.shields.io/badge/BRAT-一键安装%20Apple%20Journal-8A2BE2?style=for-the-badge)](obsidian://brat?plugin=Carambola1437/Journal-For-Obsidian)
[![GitHub release](https://img.shields.io/github/v/release/Carambola1437/Journal-For-Obsidian)](https://github.com/Carambola1437/Journal-For-Obsidian/releases)
[![Fork of ObJournal](https://img.shields.io/badge/fork%20of-Lam--L%2FObJournal-181717)](https://github.com/Lam-L/ObJournal)

> **0.1.0 — 首个公开测试版。** 本仓库是 [Lam-L/ObJournal](https://github.com/Lam-L/ObJournal)（MIT）的 GitHub Fork，保留了上游提交历史。

---

## 功能

- **日记流**：按「今天 / 昨天 / 月份」分组，卡片显示标题、摘要、日期、天气、地点和照片墙。摘要使用 Obsidian 原生渲染器**支持 Markdown**。
- **月历 / 那年今日**：月历带条目圆点和封面缩略图；「那年今日」展示往年同月同日的日记。
- **地图视图**：时间线 / 日历之外的第三个视图，把所有带坐标的日记显示为地图图钉（同一地点的多篇日记聚合显示数量）。图钉优先显示首篇日记的照片，点击可预览该地点的日记列表并打开；支持拖动平移、滚轮 / 按钮缩放、一键显示全部地点，并提示还有多少篇日记没有地点。使用设置中选择的 OSM / Mapbox / 高德地图底图。
- **新建日记**：`+` 或侧边栏书本图标打开手记视图，点击 **New Entry** 创建以日期命名的笔记，带 frontmatter（`date` / `weather` / `location` / `title`），支持自定义模板。
- **日记编辑器**：**照片集中在上方，文字在下方书写**，图片不会夹在文字中间。点 **从相册导入** 可直接打开手机相册选择照片（桌面端为文件选择器），照片会被复制进 Vault 的附件文件夹并嵌入日记；也可点 **从 Vault 选择** 使用已有图片。写作区是单区域 Markdown Live Preview 编辑器，带格式工具栏。
- **照片时间与地点**：导入的图片会自动读取 EXIF 拍摄时间和 GPS 坐标，但**不会自动填入**日记。选择日期时，日历下方会以**缩略图**列出「使用照片的时间」（缩略图 + 识别到的日期）；选择地点时，弹窗顶部会以**可横向滑动的缩略图卡片**列出「使用照片的地点」（缩略图 + 📍 标记 + 文件名小字），直接点图片即可选用。地点字段始终显示由坐标反查出的**地点名称**（优先使用坐标附近的地图 POI，否则使用精简地址），不会把坐标当作名称；反查失败时会提示检查地图服务或 API Key。
- **默认图片保存位置**：在「设置 → 照片」中可以选择 **Vault 根目录**或 Vault 内的任意文件夹，也可以直接新建文件夹（如 `attachments/照片`）。从相册导入的照片会保存到该位置，不存在的文件夹会自动创建；已导入的图片不会移动。
  - 日期：文本输入 + 日历弹窗
  - 天气：文本输入 + 天气图标选择
  - 地点：文本输入 + 交互式地图 + **全球地点搜索**
- **多语言（11 种）**：English、简体中文、繁體中文、日本語、Français、Deutsch、Español、한국어、Português、Русский、Italiano，自动跟随 Obsidian 界面语言，包括地图搜索结果。
- **本地存储**：IndexedDB 缓存条目与缩略图，笔记不上传；仅在使用地图/地点搜索时请求地图服务。

## 地图服务与 API Key

设置 → **地图与地点搜索**：

| 服务 | 说明 |
|---|---|
| OpenStreetMap（默认） | 免费、无需密钥；地图瓦片自动在 OSM 日本 / 德国 / 法国 HOT / 官方镜像间回退，地点搜索与反查使用 Photon（OSM 数据），国内可直连。 |
| Mapbox | 填写公开 Access Token（`pk....`），使用 Mapbox 底图与 Geocoding 全球搜索，自动传 `language` 与 `worldview=cn`。 |
| 高德地图（Amap） | 在高德开放平台创建「**Web服务**」类型 Key 并启用 Web 服务 API；使用高德中文底图与 `v3/place/text` 地点搜索，中国境内地点最全。自动进行 GCJ-02 ↔ WGS-84 坐标转换，保证图钉准确、笔记坐标在不同地图服务间一致。 |

## 不包含

- **建议 / 写作提示 /「值得记录的时刻」功能被有意省略。**

## 使用

### 安装

**BRAT（推荐，一键安装）**

1. 在 Obsidian 社区插件中安装 [BRAT](https://github.com/TfTHacker/obsidian42-brat)。
2. 点击上方 **通过 BRAT 安装** 按钮，或在 BRAT 设置 → Add beta plugin 中输入 `Carambola1437/Journal-For-Obsidian`。
3. 选择 `0.1.0` 版本并启用 **Apple Journal**。

**手动安装**：从 [0.1.0 Release](https://github.com/Carambola1437/Journal-For-Obsidian/releases/tag/0.1.0) 下载 `main.js`、`manifest.json`、`styles.css`，放入 `{vault}/.obsidian/plugins/apple-journal/`，重载 Obsidian 并启用 **Apple Journal**。

### 开始写日记

1. 设置 → **Apple Journal** → 选择日记文件夹（或扫描整个 Vault）。
2. 点击侧边栏书本图标，或 `Ctrl/Cmd + P` → **Open Apple Journal**。
3. 点击 **New Entry** 写下今天的日记。

## 构建

```bash
npm install
npm run build
```

`npm run build` 会依次做类型检查、合并两套样式（`src/styles/base.css` + `src/styles/app.css` → `styles.css`）并打包插件；只改样式时可用 `npm run build-css`。

## v2 界面与重构

- **首页**：居中阅读栏、衬线大标题、胶囊式「时间线 / 日历」分段切换、陶土橙「新建日记」按钮、柔和圆角卡片与元信息标签。
- **日历**：紧凑圆角日期格，有日记的日期以强调色浅底标示，今天为强调色圆点。
- **编辑页**：居中写作宽度、大号衬线标题、胶囊式日期 / 天气 / 地点字段、照片占位区，以及带图标工具栏与保存状态提示的卡片式 Markdown Live Preview 编辑区。
- **代码**：编辑逻辑拆为 `useJournalDraft`（串行自动保存与切换/关闭时落盘）、`EntryMetaFields`、`EntryGallery`；统一 `openEntry` 入口；修复重复加载、保存竞态以及空 `weather:` 跨行误读 `location:` 的问题。详见 [CHANGELOG.md](CHANGELOG.md)。

![时间线](docs/screenshots/home.png)
![日历](docs/screenshots/calendar.png)
![编辑页](docs/screenshots/editor.png)
