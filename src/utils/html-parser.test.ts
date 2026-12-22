import { describe, expect, it } from 'vitest'
import * as cheerio from 'cheerio'
import { htmlToMarkdown } from './helper'

describe('HTML 解析安全回归', () => {
    it('应能安全解析包含连续低代理项的 HTML 输入', () => {
        const content = '前缀\uDC00\uDC00<div><img src="https://example.com/a.png">正文</div>'

        expect(() => cheerio.load(content)).not.toThrow()

        const $ = cheerio.load(content)
        expect($('img').attr('src')).toBe('https://example.com/a.png')
        expect($('body').text()).toContain('正文')
        expect(() => htmlToMarkdown($('body').html() || '')).not.toThrow()
    })

    it('应能安全解析大量畸形代理项与深层嵌套标签', () => {
        const content = `${'\uDC00'.repeat(1000)}${'<div>'.repeat(1000)}内容${'</div>'.repeat(1000)}`

        const $ = cheerio.load(content)
        expect($('body').text()).toContain('内容')
        expect(() => $('body').html()).not.toThrow()
    })
})
