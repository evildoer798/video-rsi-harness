import { chromium } from 'playwright-core'
import { serve } from './serve.mjs'

export async function launch() {
  if (process.env.CHROMIUM_PATH)
    return chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH })
  for (const options of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
    try {
      return await chromium.launch({ headless: true, ...options })
    } catch (e) {
      if (!/doesn't exist|not found|not installed|executable|ENOENT/i.test(e.message)) throw e
    }
  }
  throw new Error('Install a Chromium browser with npx playwright-core install chromium, or set CHROMIUM_PATH.')
}

export async function openBrowser() {
  const service = await serve()
  let browser
  try {
    browser = await launch()
    const page = await browser.newPage()
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === service.url ? route.continue() : route.abort(),
    )
    await page.goto(service.url + '/web/frame.html')
    await page.waitForFunction(() => !!window.capture)
    return {
      page,
      browser,
      url: service.url,
      close: async () => {
        try {
          await browser.close()
        } finally {
          await service.close()
        }
      },
    }
  } catch (e) {
    await browser?.close()
    await service.close()
    throw e
  }
}
