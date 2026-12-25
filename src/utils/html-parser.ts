import * as cheerio from 'cheerio'
import { adapter as htmlparser2TreeAdapter } from 'parse5-htmlparser2-tree-adapter'

/**
 * HTML 解析资源边界守卫。
 *
 * 背景：当前 cheerio@1.2.0 仍传递依赖 domutils@3.2.2，受
 * GHSA-42h4-gpjh-8xhf（removeSubsets 处理深层/宽文档 CPU 放大）等公告影响。
 * 1) 解析前：限制 UTF-8 体积与“标签样序列”数量（`<` 或 `</` 后接 ASCII 字母），
 *    采用不解释标记语义的保守上界计数，不会漏计真实开始/结束标签，避免超大/超宽输入进入解析器；
 * 2) 解析中：包装 parse5-htmlparser2 树适配器，在 createElement 超过上限时立即中止解析，
 *    防止 `</br>` 等结束标签合成元素或格式重建在解析阶段放大节点/内存；
 * 3) 解析后、任何 cheerio 选择器/遍历/HTML 转换前：基于真实解析出的 DOM 校验
 *    元素节点数量与嵌套深度，避免不可信 RSS HTML 进入 domutils/cheerio-select
 *    或递归 HTML 转换（domino）导致 CPU/栈耗尽。
 * 预扫描可能把注释、脚本、属性值或 CDATA 内的标签样文本计入而提前拒绝（fail-closed），
 * 不替代完整 HTML5 解析器；超限时抛出不含原始 HTML 内容的错误。
 */

export type HtmlLimitExceeded = 'bytes' | 'depth' | 'tags'

export interface HtmlComplexityLimits {
    maxBytes: number
    maxDepth: number
    maxTags: number
}

export interface HtmlPreParseResult {
    bytes: number
    /** 保守上界：`<` 或 `</` 后接 ASCII 字母的出现次数（可能高估注释/属性/原始文本中的标签样序列） */
    tags: number
}

export interface HtmlDomComplexityResult {
    tags: number
    maxDepth: number
}

export const HTML_PARSE_LIMITS: HtmlComplexityLimits = Object.freeze({
    maxBytes: 2 * 1024 * 1024,
    maxDepth: 128,
    maxTags: 10_000,
})

export class HtmlContentLimitError extends Error {
    readonly reason: HtmlLimitExceeded

    constructor(reason: HtmlLimitExceeded, message: string) {
        super(message)
        this.name = 'HtmlContentLimitError'
        this.reason = reason
    }
}

interface DomNodeLike {
    type?: unknown
    children?: unknown
}

const NON_ELEMENT_NODE_TYPES = new Set(['root', 'text', 'comment', 'directive', 'doctype'])

function isAsciiLetter(code: number): boolean {
    return (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
}

function isElementNode(node: DomNodeLike): boolean {
    return typeof node.type !== 'string' || !NON_ELEMENT_NODE_TYPES.has(node.type)
}

/**
 * 解析前校验 HTML 体积与标签样序列上界；超限抛出不含原始 HTML 内容的错误。
 * 计数不依赖 HTML5 词法状态，因此原始文本/CDATA/注释中的伪标签只会被高估而不会漏计。
 */
export function assertHtmlWithinLimits(html: string, limits: HtmlComplexityLimits = HTML_PARSE_LIMITS): HtmlPreParseResult {
    if (typeof html !== 'string') {
        throw new HtmlContentLimitError('bytes', 'HTML 内容不是字符串')
    }
    const len = html.length
    // UTF-8 字节数始终不小于 UTF-16 code unit 数；先做无分配的快速拒绝
    if (len > limits.maxBytes) {
        throw new HtmlContentLimitError('bytes', `HTML 内容超过大小限制（${len} > ${limits.maxBytes} 字节）`)
    }
    const bytes = new TextEncoder().encode(html).byteLength
    if (bytes > limits.maxBytes) {
        throw new HtmlContentLimitError('bytes', `HTML 内容超过大小限制（${bytes} > ${limits.maxBytes} 字节）`)
    }

    let tags = 0
    let index = 0
    while (index < len) {
        const lt = html.indexOf('<', index)
        if (lt === -1) {
            break
        }
        const nameCode = html.charCodeAt(lt + 1) === 47 ? html.charCodeAt(lt + 2) : html.charCodeAt(lt + 1)
        if (isAsciiLetter(nameCode)) {
            tags += 1
            if (tags > limits.maxTags) {
                throw new HtmlContentLimitError('tags', `HTML 标签样序列数量超过限制（${tags} > ${limits.maxTags}）`)
            }
        }
        index = lt + 1
    }
    return { bytes, tags }
}

/**
 * 基于已解析 DOM 精确校验元素节点数量与嵌套深度。
 * 必须在任何 cheerio 选择器/遍历/渲染调用之前执行；使用显式栈迭代，避免深 DOM 递归溢出。
 */
export function assertDomWithinLimits(root: unknown, limits: HtmlComplexityLimits = HTML_PARSE_LIMITS): HtmlDomComplexityResult {
    if (!root || typeof root !== 'object' || Array.isArray(root) || !Array.isArray((root as DomNodeLike).children)) {
        throw new HtmlContentLimitError('depth', 'HTML DOM 根节点无效')
    }
    let tags = 0
    let maxDepth = 0
    const stack: Array<{ node: DomNodeLike, depth: number }> = [{ node: root as DomNodeLike, depth: 0 }]
    while (stack.length > 0) {
        const current = stack.pop()!
        const children = current.node.children
        if (!Array.isArray(children)) {
            continue
        }
        for (const child of children) {
            if (!child || typeof child !== 'object') {
                continue
            }
            const childNode = child as DomNodeLike
            if (isElementNode(childNode)) {
                tags += 1
                const depth = current.depth + 1
                if (depth > maxDepth) {
                    maxDepth = depth
                }
                if (tags > limits.maxTags) {
                    throw new HtmlContentLimitError('tags', `HTML 元素节点数量超过限制（${tags} > ${limits.maxTags}）`)
                }
                if (depth > limits.maxDepth) {
                    throw new HtmlContentLimitError('depth', `HTML DOM 嵌套深度超过限制（${depth} > ${limits.maxDepth}）`)
                }
                stack.push({ node: childNode, depth })
            } else if (Array.isArray(childNode.children)) {
                // 文档/模板等非元素容器不增加元素深度，但继续遍历其子节点
                stack.push({ node: childNode, depth: current.depth })
            }
        }
    }
    return { tags, maxDepth }
}

/**
 * 在受控解析流程中加载 HTML：
 * 1) 解析前校验体积与标签样序列上界；
 * 2) 通过包装 parse5 树适配器，在解析过程中对已创建元素节点数设硬上限，
 *    防止结束标签转开始标签（如 `</br>`）、格式重建或隐式节点在内存中放大；
 * 3) 解析后、任何选择器/遍历前对真实 DOM 精确校验深度与节点数。
 */
export function loadHtmlWithGuard(html: string, limits: HtmlComplexityLimits = HTML_PARSE_LIMITS): ReturnType<typeof cheerio.load> {
    assertHtmlWithinLimits(html, limits)
    let createdElements = 0
    const guardedAdapter: typeof htmlparser2TreeAdapter = {
        ...htmlparser2TreeAdapter,
        createElement(tagName, namespaceURI, attrs) {
            createdElements += 1
            if (createdElements > limits.maxTags) {
                throw new HtmlContentLimitError('tags', `HTML 元素节点数量超过限制（解析阶段已创建 ${createdElements} > ${limits.maxTags}）`)
            }
            return htmlparser2TreeAdapter.createElement(tagName, namespaceURI, attrs)
        },
    }
    const $ = cheerio.load(html, { treeAdapter: guardedAdapter })
    assertDomWithinLimits($.root()[0], limits)
    return $
}
