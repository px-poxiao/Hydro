# @hydrooj/ui-next

React frontend for RJOI. 本项目采用**渐进式迁移**：ui-next 只接管已经迁移的页面，
其余页面继续由 `ui-default`（Nunjucks）渲染，因此可以一页一页地重写整个前端而
不会影响线上功能。

当前已迁移：

- 首页 `main.html`
- 题库 `problem_main.html`
- 题目详情 `problem_detail.html`
- 提交代码 `problem_submit.html`
- 添加/编辑题目 `problem_edit.html`
- 题解 `problem_solution.html`
- 评测记录 `record_main.html`
- 记录详情 `record_detail.html`
- 用户主页 `user_detail.html`
- 登录 `user_login.html`
- 注册 `user_register.html`
- 通知 `home_messages.html`
- 用户管理 `manage_user_priv.html`
- 比赛列表 `contest_main.html`
- 添加/编辑比赛 `contest_edit.html`
- 比赛详情 `contest_detail.html`
- 比赛题目列表 / 提交 / 公告 `contest_problemlist.html`
- 比赛排行榜 `contest_scoreboard.html`

视觉风格参考 [Fubaogege / RJOI](https://github.com/Fubaogege/fubaogege.github.io)：
青冰蓝主题、白色卡片、顶部栏 + 左侧栏、比赛页头部的 tab + 右侧信息栏。

## 工作原理

```
浏览器请求 /contest/xxx
        │
        ▼
 framework renderHTML('contest_detail.html')
        │
        ├─ 模板在 shared/migrated.ts 中？
        │     ├─ 是 → ui-next 返回 React shell（注入页面数据）
        │     └─ 否 → 直接调用 ui-default renderer，返回旧页面
        ▼
 React Router 用 x-hydro-inject 拉取 JSON 数据
        │
        ├─ 页面已注册（src/pages/index.ts）→ 渲染 React 页面
        └─ 页面未注册 → window.location.replace()，让服务器走旧渲染器
```

服务端还会把 React 页面无法自行推导的信息（权限、比赛状态、邀请码需求等）
放进 `args.uiHints`，见 `index.ts` 的 `buildUiHints`。

> `uiHints` 只包含布尔值和公开 id，不能放入 `tdoc._code` 之类的秘密。

## 目录结构

```
packages/ui-next/
├── index.ts                 # 服务端：构建、注入、旧页面回退
├── shared/migrated.ts       # 已迁移模板清单（服务端 + 前端共享）
└── src/
    ├── components/
    │   ├── layout.tsx       # 顶部栏 + 侧栏 + 主内容
    │   ├── link.tsx         # SPA Link（支持路由名 / 参数 / query）
    │   ├── markdown.tsx     # 调用 POST /markdown，保持服务端渲染一致
    │   ├── ui.tsx           # Tag / Badge / Empty / Pagination / Avatar
    │   ├── icons.tsx        # 统一线性图标
    │   └── contest/         # 比赛页共享组件（页头 / 信息栏 / 倒计时）
    ├── context/             # page data + SPA router
    ├── hooks/               # useBuildUrl / useNow / useDocumentTitle
    ├── i18n/                # window.HydroLocale + 中文兜底
    ├── pages/               # 页面实现 + 注册表
    ├── styles/              # 设计 token / 基础样式 / 布局 / 比赛样式
    ├── types/hydro.ts       # 服务器数据类型的子集
    └── utils/contest.ts     # 赛制、状态、日期、分数颜色
```

## 新增一个已迁移页面

1. 在 `src/pages/` 下创建页面组件，例如 `problem_main.tsx`。
2. 在 `src/pages/index.ts` 注册：

   ```ts
   registerPage('problem_main', () => import('./problem_main'));
   ```

3. 把模板名加入 `shared/migrated.ts`：

   ```ts
   export const MIGRATED_TEMPLATES = [
     // ...
     'problem_main.html',
   ] as const;
   ```

服务端会在下次渲染时自动把 `problem_main.html` 交给 React，其他页面不受影响。

如果页面需要额外权限信息，在 `index.ts` 的 `buildUiHints` 中补充布尔值，并在页面里
通过 `usePageData().args.uiHints` 读取。

## 页面编写约定

- 使用 `usePageData()` 读取服务端注入的数据；不要直接调用内部 API。
- 使用 `<Link to="route_name" params={{ ... }} query={{ ... }} />` 做站内跳转，
  这样能保持 SPA 体验。
- 使用 `t('source string')` 翻译；新增文案优先使用 Hydro 已有翻译 key，
  ui-next 专属文案在 `src/i18n/index.ts` 里有中文兜底。
- 使用 `/markdown` 渲染用户内容（`<Markdown>`），不要自己实现 markdown。
- 样式统一使用 `hx-` 前缀，颜色/圆角/阴影优先使用 `styles/tokens.css` 中的变量。
- 表单（报名、提交公告等）可以直接使用原生 `method="post"`，提交后由服务器重定向，
  这样不需要在客户端重新实现 CSRF / 权限逻辑。

## 开发 / 构建

```bash
# 开发模式（需要设置 DEV 环境变量启动 Hydro）
yarn dev

# 类型检查 + 生产构建
yarn build:ui-next

# 仅构建前端资源
yarn workspace @hydrooj/ui-next vite build
```

生产构建输出到 `public/`，静态资源位于 `/ui-next-assets/*`，由 Hydro 的静态目录
（`~/.hydro/static`）提供服务。
