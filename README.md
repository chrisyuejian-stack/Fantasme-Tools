# 枫琴工具站（Fantasme Tools v7.0）

枫琴国际艺术学院内部员工工具站，基于 **Cloudflare Pages（Advanced Mode `_worker.js`）+ Cloudflare D1 + Cloudflare R2** 构建。

本版本从 v6.2 部署包完整还原源码工程，**剥离了已迁移至申请系统的院校要求库（`/req/`）**，并将云端存储权限升级为 **个人独立空间 + 团队共享库 + 自定义协作空间**，同时保持与线上 D1 表名和 R2 路径前缀 100% 兼容，可直接平滑部署。

---

## 包含模块

1. **学生方案生成器（`/plan/`）**
   - 表单编辑、A4 实时预览、PDF 导出/反导入、内置/自定义院校·师资·课程资料库、自由排版照片页。
   - 服务端受保护的课程模板与费用核算引擎（`/api/plan-engine/*`）。
   - AI 方案助手 v6（`/api/studio2/plan/*`）：咨询记录填表、阶段与课程规划、内部价目表与报价拟合。
2. **Offer 海报生成器（`/offer/`）**
   - 支持 PDF / 图片导入、院校自动识别、隐私遮挡（马赛克/色块）及导出提醒、二维码配置、单张/批量导出。
3. **公众号编辑器（`/wx/`）**
   - 卡片/块级排版、品牌与模板风格、一键复制到公众号后台、长图导出。
   - AI 公众号助手与自有 R2 图库（`/api/studio2/wx/*`、`/api/studio2/lib/*`）：大纲设计、逐节起草、改写、事实核对（含联网核查）、多源智能配图。
4. **门户、账号与多空间权限后台（`/`、`/login/`）**
   - 三级角色：`admin`（管理员）、`editor`（编辑）、`viewer`（只读）。
   - 管理员可在首页直接查看全部个人空间与团队共享库的文档/素材统计，并配置细粒度成员权限。

---

## 云端存储与单账号权限模型（R2 + D1）

所有文档 JSON 与素材文件均持久化在 **Cloudflare D1 + R2**（浏览器 `localStorage` 仅用于账号及空间隔离的待同步草稿队列 `outbox`）：

| 空间类型 | 空间 ID | 默认读写权限 |
| --- | --- | --- |
| **个人独立空间**（默认） | `personal-<user_id>` | 仅本人（`owner`）和全局管理员可读写；其他同事完全隔离不可见，也可按需单独邀请同事为 `read` / `write` |
| **团队共享库** | `team-library` | `admin` 为 `owner`，`editor` 默认 `write`（管理员可针对特定账号设为 `read`），`viewer` 为 `read` |
| **自定义协作空间** | `space-<id>` | 创建者与管理员为 `owner`，按成员表 `fq_cloud_members` 授权 `read` / `write` |

- **跨空间发布 / 复制（`POST /api/cloud/copy`）**：在个人空间起草完成后，可一键「发布到团队共享库」，或将团队共享库中的模板「复制到个人空间」，后端会自动连同关联的 R2 图片/PDF 素材一起复制并重写引用。
- **线上数据平滑兼容**：沿用 `fq_cloud_spaces`、`fq_cloud_members`、`fq_cloud_docs`、`fq_cloud_versions`、`fq_cloud_assets` 等原有 D1 表，以及 `shared-docs-v1/<space>/<tool>/...`、`cloud-v1/<space>/<tool>/...`、`studio-lib/...` 等原有 R2 路径前缀。线上已有 `team-library` 数据无需迁移即可直接读取。

---

## 外部院校要求库 API 适配（对接申请系统）

院校要求库（`/req/`、`/api/ai/*`、`/api/data/*`）已从本仓库剥离，访问 `/req/` 会返回 `410` 迁移提示页。

如需让方案助手和公众号助手继续读取迁移后的申请系统院校数据，只需在 Cloudflare Pages 环境变量中配置：

- `REQ_API_URL`：申请系统提供的只读快照接口 URL（`GET`）
- `REQ_API_TOKEN`（可选，建议作为 Secret 配置）：请求头 `Authorization: Bearer <token>`
- `REQ_API_CACHE_TTL`（可选，默认 `300` 秒）：Worker 内存缓存时长

未配置 `REQ_API_URL` 时，方案助手和公众号助手会自动平滑降级（支持粘贴素材、网页链接、通用 AI 和 Brave Search 联网核查），不会报错。

外部接口预期返回 JSON 结构（与原 `reqdb` 导出格式完全一致）：

```json
{
  "exportedAt": "2026-12-16",
  "taxonomy": {
    "levels": [{ "id": "UG", "zh": "本科", "en": "Undergraduate" }],
    "countries": [{ "id": "UK", "zh": "英国", "en": "United Kingdom" }],
    "majors": [{ "id": "piano", "group": "classical", "zh": "古典钢琴", "en": "Piano" }],
    "cats": [{ "id": "audition", "zh": "考试要求", "en": "Audition Requirements" }],
    "stages": []
  },
  "schools": [
    {
      "id": "rcm",
      "zh": "皇家音乐学院",
      "en": "Royal College of Music",
      "abbr": "RCM",
      "country": "UK",
      "web": "https://www.rcm.ac.uk",
      "deadlines": []
    }
  ],
  "records": [
    {
      "id": "rcm-ug-aud-piano",
      "school": "rcm",
      "country": "UK",
      "level": "UG",
      "majors": ["piano"],
      "cat": "audition",
      "prog": "BMus Piano",
      "zh": "...",
      "en": "...",
      "src": ["https://www.rcm.ac.uk/..."]
    }
  ]
}
```

---

## 本地构建、测试与部署

```bash
# 安装构建依赖（esbuild）
npm install

# 构建 dist/（生成 dist/_worker.js 并复制 public/）
npm run build

# 运行自动化测试（认证、多空间权限隔离、跨空间复制、R2+D1 持久化、院校库剥离与外部适配）
npm test

# 部署到 Cloudflare Pages（或在 Cloudflare Dashboard 连接本仓库，Build command 填 npm run build，输出目录填 dist）
npm run deploy
```

### Cloudflare Pages 必要绑定与环境变量

- **D1 Binding**：`DB`
- **R2 Binding**：`MEDIA`
- **Secrets / 环境变量**：
  - `SETUP_CODE`：首次初始化管理员账号的设置码（已有线上用户时可不设）
  - `DEEPSEEK_API_KEY`：AI 模型 API Key（支持通过 `AI_BASE_URL`、`AI_MODEL`、`AI_PRO_MODEL` 覆盖）
  - `BRAVE_SEARCH_API_KEY`（可选）：公众号联网核查与搜索
  - `PEXELS_API_KEY`（可选）：公众号免费商用配图
  - `REQ_API_URL` / `REQ_API_TOKEN`（可选）：外部申请系统院校要求库 API