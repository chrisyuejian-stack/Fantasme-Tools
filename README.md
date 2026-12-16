# 枫琴官网与工具箱（Fantasme Academy Website + Self-Test + Staff Tools v8.0）

基于 **Cloudflare Pages（`_worker.js`）+ Cloudflare D1 + Cloudflare R2** 构建的一体化站点：
- **对外官网前端（`/`）** + **音乐留学自我评测（`selftest.fantasmearts.com` 与 `/selftest/`）**
- **内部员工工具箱（`/tools/` → 学生方案 `/plan/`、Offer 海报 `/offer/`、公众号编辑器 `/wx/`）**
- **统一共享后台（`/tools/` 账号与空间权限 + `/admin/` 官网内容、留资 AI 分拣、校区与访问统计）**

已彻底移除旧版教务系统（`/edu/`）、旧版内嵌申请系统（`/apply/`）和已迁出的院校要求库（`/req/`）。

---

## 站点路由总览

| 路径 / 域名 | 访问权限 | 说明 |
| --- | --- | --- |
| `/`、`/programs`、`/platform`、`/schools`、`/schools/*`、`/offers`、`/events`、`/campus`、`/partners` | 公开 | 枫琴国际艺术官方前端，顶部栏、系统卡片与页脚均提供「枫琴工具箱」入口（`/tools/`） |
| `selftest.fantasmearts.com` 或 `/selftest/` | 公开 | 3 分钟音乐留学自我评测工具（自动读取在线顾问二维码配置并记录公开访问统计） |
| `/tools/` | 员工登录（`fq_session`） | 枫琴工具箱门户：三大工具入口、成员管理、R2+D1 空间权限总览；管理员可直接免二次登录进入 `/admin/` |
| `/plan/`、`/offer/`、`/wx/` | 员工登录（`fq_session`） | 学生方案生成器、Offer 海报生成器、公众号编辑器（含 AI 助手与 R2+D1 多空间同步） |
| `/admin/` | 共享管理员登录 | 官网与留资管理后台：首屏与区块配置、校区管理、联系二维码、自测二维码、咨询线索 AI 分拣与企微通知、访问统计、R2 媒体库 |
| `/login/` | 公开 | 统一员工登录页（登录后默认跳转 `/tools/`，支持 `?next=` 返回目标页） |
| `/req/` | 已迁移（`410`） | 院校要求库已迁至申请系统，本仓库仅通过 `REQ_API_URL` 预留只读适配接口 |

---

## 共享后台与单账号存储权限

### 1. 共享管理员登录体系
- 在 `/login/` 登录为 `admin` 角色的员工，进入 `/tools/` 后可直接点击「官网与留资后台（`/admin/`）」进入，**无需重复输入密码**。
- `/api/admin/login` 同时兼容：
  1. 共享 `users` 表的管理员账号登录（`login + password`）；
  2. 旧版 `ADMIN_PASSWORD` 环境变量密码登录（向下兼容）。

### 2. 工具箱多空间存储权限（R2 + D1）
所有文档 JSON 与素材文件均持久化在 **Cloudflare D1 + R2**（浏览器 `localStorage` 仅作账号和空间隔离的待同步队列）：
- **个人独立空间（`personal-<user_id>`，默认）**：每位账号独立读写，其他同事不可见；所有者可按需邀请同事设为 `read` / `write`。
- **团队共享库（`team-library`）**：`admin` 为 `owner`，`editor` 默认 `write`（管理员可对特定账号覆写为 `read`），`viewer` 全局只读。
- **跨空间发布与复制（`POST /api/cloud/copy`）**：一键将个人空间成品发布到团队共享库（或反之），自动连同关联 R2 素材一起复制并重写引用。

### 3. 双库平滑兼容（`DB` + 可选 `SITE_DB`）
- 工具箱账号、会话与云端空间表使用 `DB`（线上 `fq-tools`）；
- 官网配置、线索、校区与访问统计表优先使用 `SITE_DB`（线上 `fantasme-site-db`），若未单独绑定 `SITE_DB` 则自动复用 `DB`，支持零迁移平滑部署。

---

## 本地构建、测试与部署

```bash
npm install
npm run build   # 打包 src/index.js -> dist/_worker.js 并复制 public/ -> dist/
npm test        # 端到端测试：官网/自测/留资/统计、共享管理员鉴权、多空间 R2+D1 权限隔离、外部院校库适配
npm run deploy  # 通过 wrangler pages deploy dist 发布到 Cloudflare Pages
```