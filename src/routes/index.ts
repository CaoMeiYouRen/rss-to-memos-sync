import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { env, getRuntimeKey } from 'hono/adapter'
import { bearerAuth } from 'hono/bearer-auth'
import { Article, Bindings } from '../types'
import { filterArticles } from '@/utils/rss-helper'
import { Api, V1Visibility } from '@/apis/memos'
import { logger } from '@/middlewares/logger'
import { htmlToMarkdown } from '@/utils/helper'
import { assertHtmlWithinLimits, loadHtmlWithGuard } from '@/utils/html-parser'

const app = new Hono<{ Bindings: Bindings }>()

app.use('*', (c, next) => {
    const AUTH_TOKEN = env(c).AUTH_TOKEN
    if (AUTH_TOKEN) {
        return bearerAuth({ token: AUTH_TOKEN })(c as any, next)
    }
    return next()
})

// app.post('/syncFromUrl', async (c) => {
//     const { MEMOS_API_URL, MEMOS_ACCESS_TOKEN } = env(c)
//     const { url } = await c.req.json<SyncBody>()
//     if (!url) {
//         throw new HTTPException(400, {
//             message: 'URL is required',
//         })
//     }
//     // const feed = await rssParserURL(url)

// })

type SyncFromArticlesBody = Article[]

app.post('/syncFromArticles', async (c) => {
    if (getRuntimeKey() !== 'workerd') {
        return c.json({ error: 'This function is only available in Cloudflare Workers' }, 500)
    }
    const { MEMOS_API_URL, MEMOS_ACCESS_TOKEN, UPLOADER_URL, D1, UPLOADER_AUTH_TOKEN } = env(c)
    if (!MEMOS_API_URL || !MEMOS_ACCESS_TOKEN) {
        throw new HTTPException(500, {
            message: 'MEMOS_API_URL or MEMOS_ACCESS_TOKEN is not set',
        })
    }
    const articles = await c.req.json<SyncFromArticlesBody>()
    if (!articles?.length) {
        throw new HTTPException(400, {
            message: 'articles is required',
        })
    }
    const parsedArticles = articles.map((article) => ({
        ...article,
        pubDate: article.pubDate ? new Date(article.pubDate) : undefined,
        createdAt: article.createdAt ? new Date(article.createdAt) : article.createdAt,
        updatedAt: article.updatedAt ? new Date(article.updatedAt) : article.updatedAt,
    }))
    const filteredArticles = filterArticles(parsedArticles, {
        filter: {
            limit: 5,
            time: 3600 * 24, // 24 小时
        },
        filterout: {
            title: '关注了|赞了|抽奖|分享了|广告|转发动态',
        },
    })
    if (!filteredArticles?.length) {
        return c.json({
            message: 'No articles to sync',
        }, 200)
    }
    const memosApi = new Api({
        baseUrl: MEMOS_API_URL,
        baseApiParams: {
            headers: {
                Authorization: `Bearer ${MEMOS_ACCESS_TOKEN}`,
            },
        },
    })
    const createMemo = memosApi.api.memoServiceCreateMemo
    // 统计成功/失败/跳过的数量
    let successCount = 0
    let failCount = 0
    let skipCount = 0
    for await (const article of filteredArticles) {
        try {
            const link = article.link
            // 检查 filteredArticles 是否已同步过
            // TODO 考虑基于 content 去重
            const res = await D1.prepare('SELECT * FROM article WHERE link =?').bind(link).first()
            if (res) {
                // 已同步过
                skipCount++
                continue
            }

            // 未同步过

            // TODO 应当检查 content 是否包含 title 的内容
            let content = article.content || ''
            // 校验原始 HTML 复杂度，避免超大/畸形内容在标签拼接与正则处理阶段放大开销
            assertHtmlWithinLimits(content)
            // 检查 content 中是否包含 #NoSync (不区分大小写)，如果有，则不同步
            if (/#No(-?)Sync/i.test(content)) {
                await D1.prepare('INSERT INTO article (link, content) VALUES (?,?)').bind(link, content).run()
                skipCount++
                continue
            }
            content += '\n\n' // 在内容末尾添加换行，分隔原文链接和标签
            const tags = article.categories || []
            tags.push('FromRss') // 添加标签 FromRss，用于区别来源
            // 检查 content 中是否包含 tags，如果没有，追加到 content 开头
            // 主流的 tag 有两种格式
            // 1. 以 # 开头，以空格结尾，例如 #tag1 #tag2 #tag3
            // 2. 以 # 开头，以 # 结尾，例如 #tag1# #tag2# #tag3#
            for (const tag of tags) {
                // 检查 tag 是否已存在
                if (content.includes(`#${tag} `)) {
                    continue
                }
                if (content.includes(`#${tag}#`)) {
                    content = content.replace(`#${tag}#`, `#${tag} `) // 将 #tag# 替换为 #tag 以统一格式
                    continue
                }
                // 不存在，追加到 content 末尾
                content = `${content} #${tag}`
            }
            // 在 content 末尾追加 原文链接
            content = `${content}<br/>原文链接：<a href="${link}">${link}</a>`
            // 解析前限制体积与标签数量；加载时限制解析阶段创建节点数，解析后在任何选择器/遍历前校验真实 DOM 深度与节点数
            const $ = loadHtmlWithGuard(content)
            const images = $('img')
            if (images?.length) {
                const uploaderUrl = new URL(UPLOADER_URL)
                uploaderUrl.pathname = '/upload-from-url'
                await Promise.all(images.toArray().map(async (el) => {
                    const src = $(el).attr('src')
                    if (src) {
                        // 转存图片到 R2
                        logger.log('正在转存图片', src)
                        try {
                            const { success, url } = await (await fetch(uploaderUrl, {
                                method: 'POST',
                                body: JSON.stringify({ url: src }),
                                headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${UPLOADER_AUTH_TOKEN}`,
                                },
                            })).json()
                            if (success) {
                                logger.log('转存图片成功', url)
                                $(el).attr('src', url)
                            }
                        } catch (error) {
                            logger.error('Image upload failed', error as Error)
                        }
                    }
                }))
            }
            content = $('body').html() || ''
            content = htmlToMarkdown(content)
            content = content.replace(/\n+/g, '\n').replace(/^\s+|\s+$/gm, '') // 移除多余换行符和空格
            logger.log('内容', content)
            // 同步到 memos
            await createMemo({
                content,
                visibility: V1Visibility.PUBLIC,
            })
            await D1.prepare('INSERT INTO article (link, content) VALUES (?,?)').bind(link, content).run()
            successCount++
        } catch (error) {
            logger.error('Article sync failed', error as Error)
            failCount++
        }
    }
    return c.json({
        message: 'Sync success',
        data: {
            successCount, // 成功数量
            failCount, // 失败数量
            skipCount, // 跳过数量
        },
    }, 200)

})

export default app
