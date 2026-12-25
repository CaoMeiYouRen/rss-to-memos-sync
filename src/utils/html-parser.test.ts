import { describe, expect, it } from 'vitest'
import * as cheerio from 'cheerio'
import { htmlToMarkdown } from './helper'
import { assertDomWithinLimits, assertHtmlWithinLimits, HTML_PARSE_LIMITS, HtmlContentLimitError, loadHtmlWithGuard } from './html-parser'

function expectGuardError(action: () => unknown, reason: 'bytes' | 'depth' | 'tags', marker?: string): HtmlContentLimitError {
    try {
        action()
    } catch (error) {
        expect(error).toBeInstanceOf(HtmlContentLimitError)
        const limitError = error as HtmlContentLimitError
        expect(limitError.reason).toBe(reason)
        if (marker) {
            expect(limitError.message).not.toContain(marker)
        }
        return limitError
    }
    throw new Error('预期抛出 HtmlContentLimitError')
}

describe('HTML 解析安全回归', () => {
    it('应能安全解析包含连续低代理项的 HTML 输入', () => {
        const content = '前缀\uDC00\uDC00<div><img src="https://example.com/a.png">正文</div>'

        expect(() => assertHtmlWithinLimits(content)).not.toThrow()
        expect(() => cheerio.load(content)).not.toThrow()

        const $ = cheerio.load(content)
        expect(() => assertDomWithinLimits($.root()[0])).not.toThrow()
        expect($('img').attr('src')).toBe('https://example.com/a.png')
        expect($('body').text()).toContain('正文')
        expect(() => htmlToMarkdown($('body').html() || '')).not.toThrow()
    })

    it('应在真实 DOM 层拦截深层嵌套与 HTML5 集成点绕过，且错误不包含原始 HTML', () => {
        const marker = 'SENSITIVE_HTML_MARKER'
        const cases = [
            `${marker}${'<div>'.repeat(HTML_PARSE_LIMITS.maxDepth + 1)}x`,
            `<svg><foreignObject>${'<x/>'.repeat(HTML_PARSE_LIMITS.maxDepth + 1)}`,
            `<svg><foreignObject>${'<g>'.repeat(200)}<div>`,
            `<svg>${'<input>'.repeat(200)}`,
        ]
        for (const content of cases) {
            expect(() => assertHtmlWithinLimits(content)).not.toThrow()
            const $ = cheerio.load(content)
            expectGuardError(() => assertDomWithinLimits($.root()[0]), 'depth', marker)
        }

        const deepSvg = `<svg><foreignObject>${'<x/>'.repeat(5000)}`
        expect(() => assertHtmlWithinLimits(deepSvg)).not.toThrow()
        const $deepSvg = cheerio.load(deepSvg)
        expectGuardError(() => assertDomWithinLimits($deepSvg.root()[0]), 'depth')

        const constructed = Array.from(
            { length: 126 },
            (_, i) => `<svg><foreignObject>${'<g>'.repeat(126 - i)}<div>`,
        ).join('')
        expect(() => assertHtmlWithinLimits(constructed)).not.toThrow()
        const $constructed = cheerio.load(constructed)
        expectGuardError(() => assertDomWithinLimits($constructed.root()[0]), 'depth')
    })

    it('不应把常见隐式闭合的列表段落 HTML 误判为深层 DOM', () => {
        const content = `<ul>${'<li><p>x'.repeat(70)}</ul>`

        expect(() => assertHtmlWithinLimits(content)).not.toThrow()
        const $ = cheerio.load(content)
        const result = assertDomWithinLimits($.root()[0])
        expect(result.maxDepth).toBeLessThanOrEqual(6)
        expect(result.tags).toBeLessThan(HTML_PARSE_LIMITS.maxTags)
        expect(() => htmlToMarkdown($('body').html() || '')).not.toThrow()
    })

    it('正常 RSS 文章 HTML（含脚本/注释/void 标签/可选闭合/SVG 自闭合）应通过守卫', () => {
        const content = `<!DOCTYPE html><html><head><title>测试文章</title><style>.a > .b { color: #fff; }</style></head><body>
            <!-- <div>${'<div>'.repeat(500)}</div> -->
            <article class="post"><h1>标题</h1>
            <p>第一段<script>const sample = '<div><div><div>'</script><br><img src="https://example.com/a.png" alt="图"></p>
            <ul>${'<li>列表项</li>'.repeat(50)}</ul>
            <table><tr><td>单元格 1</td><td>单元格 2</td></tr></table>
            <svg viewBox="0 0 10 10"><path d="M0 0h10v10z" /><path d="M1 1h2v2z" /></svg>
            <p>正文 <a href="https://example.com/post">链接</a></p></article></body></html>`

        const preResult = assertHtmlWithinLimits(content)
        expect(preResult.tags).toBeGreaterThan(0)
        expect(preResult.bytes).toBeLessThanOrEqual(HTML_PARSE_LIMITS.maxBytes)

        const $ = cheerio.load(content)
        const domResult = assertDomWithinLimits($.root()[0])
        expect(domResult.maxDepth).toBeLessThanOrEqual(12)
        expect(domResult.tags).toBeGreaterThan(0)
        expect(() => htmlToMarkdown($('body').html() || '')).not.toThrow()
    })

    it('解析前应拒绝超大内容与过多开始标签，并正确处理多字节与畸形注释', () => {
        const marker = 'SENSITIVE_HTML_MARKER'
        const tooLarge = `${marker}${'a'.repeat(HTML_PARSE_LIMITS.maxBytes)}`
        expectGuardError(() => assertHtmlWithinLimits(tooLarge), 'bytes', marker)

        const tooManyTags = `${marker}${'<span></span>'.repeat(HTML_PARSE_LIMITS.maxTags + 1)}`
        expectGuardError(() => assertHtmlWithinLimits(tooManyTags), 'tags', marker)

        const smallLimits = { maxBytes: 5, maxDepth: 100, maxTags: 100 }
        expectGuardError(() => assertHtmlWithinLimits('你好', smallLimits), 'bytes')

        const customLimits = { maxBytes: 1024 * 1024, maxDepth: 100, maxTags: 100 }
        // 解析前计数是保守上界：注释、属性值内的标签样文本也会计入，但不会漏计真实标签
        const commented = '<!-- <div><div><div> --><div title="a > b"><p>x</p></div>'
        expect(assertHtmlWithinLimits(commented, customLimits).tags).toBe(7)
        expect(assertHtmlWithinLimits(`<div a"<div>${'<div>'.repeat(4)}`, customLimits).tags).toBe(6)
        expect(assertHtmlWithinLimits('<!--><div><span><p>', customLimits).tags).toBe(3)
    })

    it('应对原始文本/CDATA/注释内的标签样序列保守计数，避免漏计解析放大', () => {
        const rawTextCases = [
            `<script><!--</script>${'<b>'.repeat(HTML_PARSE_LIMITS.maxTags)}`,
            `<style><!--</style>${'<b>'.repeat(HTML_PARSE_LIMITS.maxTags)}`,
            `<textarea><!--</textarea>${'<b>'.repeat(HTML_PARSE_LIMITS.maxTags)}`,
            `<svg><![CDATA[<a><!--]]>${'<b>'.repeat(HTML_PARSE_LIMITS.maxTags)}`,
        ]
        for (const content of rawTextCases) {
            expect(content.length).toBeLessThan(HTML_PARSE_LIMITS.maxBytes)
            expectGuardError(() => assertHtmlWithinLimits(content), 'tags')
        }

        // 结束标签样序列也计入保守上界（`</br>` 会被 HTML5 解析器当作 `<br>` 开始标签）
        for (const token of ['</br>', '</BR>', '</p>', '</li>']) {
            const endTagPayload = token.repeat(HTML_PARSE_LIMITS.maxTags + 1)
            expectGuardError(() => assertHtmlWithinLimits(endTagPayload), 'tags')
            expectGuardError(() => loadHtmlWithGuard(endTagPayload), 'tags')
        }

        // 大量注释应线性扫描通过（不因每条注释回扫全文退化为 O(n^2)）
        const manyComments = `${'<!--x-->'.repeat(20_000)}<p>x</p>`
        const startedAt = performance.now()
        const result = assertHtmlWithinLimits(manyComments)
        const elapsed = performance.now() - startedAt
        expect(result.tags).toBe(2)
        expect(elapsed).toBeLessThan(1000)
    })

    it('应在解析阶段中止格式重建等造成的节点放大，避免先构造超大 DOM', () => {
        // 结束标签/格式重建在源码 token 上界内仍可能放大节点，树适配器应在创建第 10001 个节点时中止
        const formattingBomb = `<div><p>${
            Array.from({ length: 600 }, (_, i) => `<b data-x="${i}">`).join('')
        }</p>${
            '<div><x></x></div>'.repeat(500)}`
        expect(() => assertHtmlWithinLimits(formattingBomb)).not.toThrow()
        expectGuardError(() => loadHtmlWithGuard(formattingBomb), 'tags')
    })

    it('应在解析后按自定义阈值拒绝过深 DOM 与过多元素节点', () => {
        const depthLimits = { maxBytes: 1024 * 1024, maxDepth: 4, maxTags: 100 }
        const shallow = cheerio.load('<div><div>x</div></div>')
        // auto-inserted html/head/body + 两个 div => maxDepth=4、tags=5
        expect(assertDomWithinLimits(shallow.root()[0], depthLimits)).toEqual({ tags: 5, maxDepth: 4 })

        const tooDeep = cheerio.load('<div><div><div>x</div></div></div>')
        expectGuardError(() => assertDomWithinLimits(tooDeep.root()[0], depthLimits), 'depth')

        const tagLimits = { maxBytes: 1024 * 1024, maxDepth: 100, maxTags: 5 }
        const tooMany = cheerio.load('<p>x</p><p>y</p><p>z</p>')
        expectGuardError(() => assertDomWithinLimits(tooMany.root()[0], tagLimits), 'tags')
    })

    it('应迭代遍历 DOM，避免深层文档在守卫自身触发栈溢出', () => {
        const content = `${'\uDC00'.repeat(1000)}${'<div>'.repeat(1000)}内容${'</div>'.repeat(1000)}`
        expect(() => assertHtmlWithinLimits(content)).not.toThrow()
        const $ = cheerio.load(content)
        expectGuardError(() => assertDomWithinLimits($.root()[0]), 'depth')
        expectGuardError(() => assertDomWithinLimits(null), 'depth')
        expectGuardError(() => assertDomWithinLimits([]), 'depth')
        expectGuardError(() => assertDomWithinLimits({}), 'depth')
        expectGuardError(() => assertDomWithinLimits({ children: 'not-array' }), 'depth')
    })
})
