import { afterEach, describe, expect, it } from 'vitest'
import app from './app'

const originalAuthToken = process.env.AUTH_TOKEN

afterEach(() => {
    if (originalAuthToken === undefined) {
        delete process.env.AUTH_TOKEN
    } else {
        process.env.AUTH_TOKEN = originalAuthToken
    }
})

describe('Hono app', () => {
    it('应正常响应根路径', async () => {
        const res = await app.request('/')
        expect(res.status).toBe(200)
        await expect(res.json()).resolves.toEqual({ message: 'Hello Hono!' })
    })

    it('应正常响应运行时信息路径', async () => {
        const res = await app.request('/runtime')
        expect(res.status).toBe(200)
        const body = await res.json()
        expect(body).toHaveProperty('runtime')
    })

    it('未匹配路由应返回统一 404 响应', async () => {
        const res = await app.request('/not-found')
        expect(res.status).toBe(404)
        await expect(res.json()).resolves.toMatchObject({
            status: 404,
            message: 'Cannot GET /not-found',
        })
    })

    it('配置 AUTH_TOKEN 后应校验 Bearer 认证', async () => {
        process.env.AUTH_TOKEN = 'test-token'
        const unauthorizedRes = await app.request('/syncFromArticles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '[]',
        })
        expect(unauthorizedRes.status).toBe(401)

        const authorizedRes = await app.request('/syncFromArticles', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer test-token',
            },
            body: '[]',
        })
        expect(authorizedRes.status).toBe(500)
        await expect(authorizedRes.json()).resolves.toMatchObject({
            error: 'This function is only available in Cloudflare Workers',
        })
    })
})
