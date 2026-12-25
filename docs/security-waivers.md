# 依赖安全豁免与缓解登记

> 最后更新：2026-12-25
> 说明：无法立即安全升级的依赖告警在此登记豁免、缓解措施、残余风险、复审期限与移除条件；豁免不隐藏 Dependabot/`pnpm audit` 告警，**不手动 dismiss/关闭 GitHub 告警**。

## 豁免清单（High）

| 告警（跟踪链接） | 严重级 | 受影响组件与范围 | 本仓解析版本 | 处置类别 | 状态与批准记录 | reviewBy |
|---|---|---|---|---|---|---|
| [Dependabot #263](https://github.com/CaoMeiYouRen/rss-to-memos-sync/security/dependabot/263) / `GHSA-42h4-gpjh-8xhf` / CVE-2026-145165（`removeSubsets()` 深层/宽文档 CPU 放大） | High | `domutils`（`>=1.3.0 <=4.0.2`） | `domutils@3.2.2` | `no-fix`（受控豁免 + 缓解） | 路径可达但已在真实 DOM 层限幅；批准记录：2026-12-25 用户指示执行受控豁免/缓解登记，延期需用户确认 | 2027-03-31 |
| [Dependabot #264](https://github.com/CaoMeiYouRen/rss-to-memos-sync/security/dependabot/264) / `GHSA-67qx-9g9r-35qr` / CVE-2026-145164（`getFeed()` 嵌套 feed 放大媒体对象） | High | `domutils`（`>=2.8.0 <=4.0.2`） | `domutils@3.2.2` | `no-fix`（受控豁免，当前不可达） | 当前代码路径不可达；引入 `getFeed()`/`parseFeed()` 前需复核；批准记录同上 | 2027-03-31 |

## 同源 moderate 告警（保持可见，不单独构成豁免）

以下 4 条中危告警与 `domutils@3.2.2` 同源，**不作为单独豁免放行**，保持 Dependabot open 可见，随 #263 的统一缓解及 `domutils` 升级一并复核/关闭：

| 告警（跟踪链接） | 严重级 | GHSA / CVE | 受影响范围 | 摘要 | 处置 |
|---|---|---|---|---|---|
| [Dependabot #259](https://github.com/CaoMeiYouRen/rss-to-memos-sync/security/dependabot/259) | Medium | `GHSA-pvqx-4ghw-x6gp` / CVE-2026-145158 | `domutils >=1.5.0 <=4.0.2` | 深层节点位置比较二次方耗时 | 保持告警；随 #263 缓解/升级跟踪 |
| [Dependabot #260](https://github.com/CaoMeiYouRen/rss-to-memos-sync/security/dependabot/260) | Medium | `GHSA-5pwf-qwq7-cwxj` / CVE-2026-145166 | `domutils >=1.0.0 <=4.0.2` | 深层文档导致 `findOne()`/`existsOne()`/`getElementById()` 栈溢出 | 同上 |
| [Dependabot #261](https://github.com/CaoMeiYouRen/rss-to-memos-sync/security/dependabot/261) | Medium | `GHSA-f3vc-4w2g-4762` / CVE-2026-145167 | `domutils >=1.1.0 <=4.0.2` | 深层文档文本提取栈溢出 | 同上 |
| [Dependabot #262](https://github.com/CaoMeiYouRen/rss-to-memos-sync/security/dependabot/262) | Medium | `GHSA-qx47-vpjg-465w` / CVE-2026-145168 | `domutils >=3.1.0 <=4.0.2` | 深层文档 `find()`/`findAll()` 二次方耗时 | 同上 |

## 依赖链、scope 与无法直接升级原因（2026-12-25 核实）

- **scope**：生产运行时传递依赖，仅经 `cheerio@1.2.0` 的 HTML 解析/选择器链进入；本仓使用点为 `src/routes/index.ts` 的 `POST /syncFromArticles`（`cheerio.load` 与 `$('img')` / `$('body').html()`）。非 devDependency，不直接调用 `domutils`。
- 生产依赖链（`pnpm why cheerio domutils` 唯一解析版本）：

  ```text
  rss-to-memos-sync@0.1.0
  └─ cheerio@1.2.0
     ├─ domutils@3.2.2
     ├─ htmlparser2@10.1.0 -> domutils@3.2.2
     └─ cheerio-select@2.1.0
        ├─ domutils@3.2.2
        └─ css-select@5.1.0 -> domutils@3.2.2
  ```

- `cheerio@1.2.0`（npm 最新版）的 `dependencies` 明确声明 `domutils: ^3.2.2`（同时 `parse5: ^7.3.0`、`undici: ^7.19.0`，本仓已有部分安全 override）；没有依赖 `domutils >= 4.1.0` 的已发布 `cheerio` 版本。
- 为在解析阶段对创建的元素节点数设硬上限，已将 `parse5-htmlparser2-tree-adapter@7.1.0` 从 cheerio 的传递依赖提升为直接依赖（与 cheerio 当前解析版本一致，不引入新包版本、不升级 domutils；`package.json` 与 `pnpm-lock.yaml` 仅增加该直接依赖声明，`pnpm install --frozen-lockfile` 校验通过）。
- 修复版本：`domutils@4.1.0+`（npm 最新 4.1.2，`type: module` ESM-only，engines `node >=20.19.0`，依赖 `domhandler@6`、`dom-serializer@3`、`domelementtype@3`）。
- 不能仅做简单 `pnpm.overrides` 把 `domutils` 抬到 4.x：`cheerio@1.2.0` 的选择器链（`cheerio-select@2.1.0` / `css-select@5.1.0`）按 `domutils@3` 的 CJS 入口与 `DomUtils` API（`isTag`、`removeSubsets`、`uniqueSort` 等）工作；直接覆盖会引发 `TypeError: adapter.isTag is not a function` 等兼容性回归（同组织 `@cao-mei-you-ren/postlight_parser` 迁移时已实测记录），需要连带升级/适配 `cheerio-select`/`css-select`/`htmlparser2`/`domhandler` 等一整条依赖，属于破坏性依赖迁移，不在本次最小变更内强塞；且 `pnpm` overrides 仅本仓生效，不随应用部署传递。

## 实际代码可达性与受影响面

- `src/routes/index.ts` 的 `POST /syncFromArticles` 仅允许在 Cloudflare Workers 运行时执行（`getRuntimeKey() === 'workerd'`），接收调用方提交的文章数组；`filterArticles` 固定 `limit: 5`（单次最多处理 5 篇）。
- 每篇文章把 `article.content`（不可信 RSS/上游 HTML，接口调用方可控）追加标签与原文链接后进入 `cheerio.load(content)`，随后执行 `$('img')` 与 `$('body').html()`；该路径会进入 `cheerio-select`/`css-select`/`domutils` 选择器与树遍历代码，**`GHSA-42h4-gpjh-8xhf` 在本仓路径上可达**，需缓解。
- `GHSA-67qx-9g9r-35qr` 依赖 `domutils.getFeed()` / `htmlparser2.parseFeed()` 处理 RSS/Atom 的 XML；本仓 RSS 解析由 `rss-parser` 完成，代码未调用 `parseFeed`/`getFeed`，也未把 RSS XML 传入 `cheerio.load`；当前正常路径**不可达**。若未来改用 `htmlparser2.parseFeed` 或直接调用 `domutils.getFeed`，需重新评估并立即升级。
- 现有边界：全局限流/超时由 `app.ts` 提供（`TIMEOUT` 默认 60000ms，`MAX_BODY_SIZE` 默认 100MB，`AUTH_TOKEN` 配置后启用 Bearer 鉴权）；`htmlToMarkdown` 使用 `@mixmark-io/domino`/`turndown`，不经过 `domutils`。现有请求体上限较大，不足以单独缓解超级节点/深层 HTML 的 CPU 消耗。
- 已核对 `cheerio@1.2.0` 的默认加载链：`cheerio.load` 使用 `parse5` + `parse5-htmlparser2-tree-adapter` 构建 domhandler 树，不调用 `domutils` 选择器/遍历；`domutils` 风险点在后续 `$('img')`、`$('body').html()` 等 `cheerio-select`/`css-select`/遍历与渲染路径。因此可在解析后、任何选择器调用前对真实 DOM 做精确校验。

## 已实施的最小缓解（2026-12-25）

- 新增 `src/utils/html-parser.ts`，采用“解析前标签样序列上界 + 解析中元素创建上限 + 解析后真实 DOM 边界”三层校验；`POST /syncFromArticles` 使用方式：
  1. 读取原始 `article.content` 后及拼接标签/原文链接后调用 `assertHtmlWithinLimits(content)`：
     - 默认上限（`HTML_PARSE_LIMITS`）：UTF-8 体积 `2 MiB`、标签样序列 `10,000`（`<` 或 `</` 后接 ASCII 字母的出现次数，覆盖开始与结束标签样序列）；超限抛出 `HtmlContentLimitError`，错误消息仅含统计值与上限，**不回显原始 HTML**。
     - 线性保守计数（`indexOf('<')` 单次前向遍历）：不解析 HTML 词法状态，因此注释、脚本/样式/textarea、CDATA、属性值内的标签样文本会被纳入上界（可能提前拒绝），但**不会漏计真实开始/结束标签**；同时避免逐注释回扫全文导致 O(n²)，并覆盖 `</br>` 等被 HTML5 解析器当作开始标签处理的结束标签。
  2. 通过 `loadHtmlWithGuard(content)` 调用 `cheerio.load(content, { treeAdapter })`：包装 `parse5-htmlparser2-tree-adapter` 的 `createElement`，在解析阶段创建的元素节点数超过 `10,000` 时立即抛出 `HtmlContentLimitError` 并中止解析，防止结束标签合成元素（如 `</br>` 重复）、格式重建/克隆或隐式节点在内存中放大。
  3. 解析完成后、**任何 cheerio 选择器/遍历/渲染之前**调用 `assertDomWithinLimits($.root()[0])`：
     - 基于 `parse5` 实际解析出的 DOM 精确校验元素节点数 `<= 10,000`（含隐式 `html/head/body`、`tbody/tr` 与格式重建节点）与元素嵌套深度 `<= 128`（含文档包装层）；使用显式栈迭代遍历，避免守卫自身在深层 DOM 上递归栈溢出；非法/空根节点按 fail-closed 拒绝。
     - 超限抛出不含原始 HTML 的 `HtmlContentLimitError`，由路由每篇文章独立 `try/catch` 计入 `failCount`，不中断同批其他文章；正常文章输出不变。
     - 该层直接度量解析器真实结果，覆盖 HTML5 集成点（SVG `foreignObject`/`desc`/`title`、MathML 文本集成点、`annotation-xml` encoding）、隐式闭合与格式重建等词法近似无法完整覆盖的绕过/误报场景；隐式闭合列表段落（如 `<ul><li><p>x` 重复）不会被误判。
- `src/utils/html-parser.test.ts` 增加/更新 9 个 HTML 安全回归用例（仓库 `pnpm test` 共 49 个用例全部通过）：低代理项畸形输入、正常 RSS 文章 HTML、解析前体积/多字节/保守标签样计数、脚本/样式/textarea/CDATA 与 `</br>`/`</BR>`/`</p>`/`</li>` 结束标签构造不漏计（超限被预扫描拒绝）、大量注释线性扫描（精确耗时上限回归）、解析阶段格式重建节点放大被树适配器中止（`formattingBomb`）、DOM 深/宽阈值、HTML5 集成点绕过（含 `<svg><foreignObject>` + `<x/>` 5000 次与递减 `<g>` 链 8379 tags 构造样例）、隐式闭合列表段落不误报、守卫自身迭代遍历 1000 层深 DOM 不栈溢出、null/[]/{} 等无效根节点拒绝、`htmlToMarkdown` 正常回归；错误消息不包含原始 HTML 标记。
- 验证命令（2026-12-25，Node v26.13.1）：`pnpm install --frozen-lockfile` 校验通过、`pnpm lint`（含 0 warning）、`pnpm typecheck`、`pnpm test`（49/49）、`pnpm build` 全部通过；未 dismiss 任何告警；cheerio/domutils 版本未变（仅将已存在的 parse5 树适配器声明为直接依赖）。

## 残余风险

- 本缓解**不修复 `domutils@3.2.2` 漏洞代码本身**，仅在进入选择器/遍历/HTML 转换前限制可处理规模；依赖告警保持 open，仍继承到下游部署。
- 解析前扫描是资源边界而非完整 HTML5 解析器；`loadHtmlWithGuard` 在解析阶段最多允许创建 10,000 个元素并会在超限时立即中止，但解析器仍需线性处理不超过 2 MiB 的文本/注释输入（CPU 开销与输入大小线性相关）；建议结合 Worker 超时/内存限制与入口限流共同防护。
- 解析前保守计数可能把正文/脚本/注释/属性中超过 10,000 个 `<tag`/`</tag` 样式的合法文本判为超限（fail-closed 误报）；解析阶段 10,000 个创建节点上限也可能使大量重复节点/格式重建的合法内容被拒绝。需按实际 RSS 内容观察并在 reviewBy 前评估是否调整上限；不得通过关闭 DOM 层校验来换取通过率。
- 10,000 创建节点上限在解析阶段按“已创建元素节点数”计（含隐式包装、模板/格式重建克隆后又被移除的节点），可能早于最终 DOM 节点数触顶；这是刻意的资源上界，属预期 fail-closed。
- 请求体上限 `MAX_BODY_SIZE` 默认 100MB，超大 body 在到达 `assertHtmlWithinLimits` 前会经历 JSON 解析与过滤逻辑；守卫会先按字符串长度快速拒绝超大内容，但仍建议部署时按实际需要调低 `MAX_BODY_SIZE` 并在公网入口配置 `AUTH_TOKEN`/上游限流。
- 异常被捕获为单篇同步失败（`failCount`），超大/过深/超宽文章会被跳过；这是预期降级，不会中断同批其他文章。
- `GHSA-67qx` 当前不可达，但若后续引入 `getFeed`/`parseFeed` 调用会恢复风险；同样 `cheerio` 若未来引入 `.find()` 等数组上下文查询，仍受同一 `domutils` 缺陷影响，解析后 DOM 边界继续作为兜底。
- 依赖级 `pnpm audit`/Dependabot 告警仍保持 open（本豁免不隐藏、不 `--ignore`），下游部署也继承该运行时依赖；上游发布兼容版本前的最终移除条件见下。

## 复审与移除条件

- **reviewBy：2027-03-31**。到期前若上游 `cheerio` 仍未发布依赖 `domutils >=4.1.0` 的兼容版本，需经用户确认延期并更新本表 `reviewBy`；未获确认则豁免失效，需重新按门禁处理（升级、替换或由用户明确决定）。也可另立任务评估替换 `cheerio`（例如改用其他 HTML 解析/提取方案）或完整迁移依赖链。
- **提前移除条件**：`cheerio` 上游发布依赖 `domutils >=4.1.0`（兼容 `cheerio-select`/`css-select`/`htmlparser2`）的版本后，升级依赖并更新锁文件，运行 `pnpm install --frozen-lockfile`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，确认 `pnpm audit` 中对应 `domutils` 告警消失且 `POST /syncFromArticles` 正常解析后移除本豁免表项；`assertHtmlWithinLimits`/`assertDomWithinLimits` 可作为深度防御保留或按新产品边界重新评估。
- **监测方式**：保留 GitHub Dependabot #259–#264 与 `pnpm audit` 告警可见；每次依赖升级/每季度复核一次 `npm view cheerio version dependencies` 与 `pnpm why domutils`；不自动 dismiss/关闭 GitHub 告警，不添加 audit ignore 规则。若缓解测试或线上出现超限误报/异常，记录并调整限制或改用请求级更小边界，不得静默关闭保护。
