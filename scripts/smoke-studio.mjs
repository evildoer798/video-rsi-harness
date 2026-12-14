import assert from 'node:assert/strict'
import { launch } from './browser.mjs'
import { serve } from './serve.mjs'
import { verifyMovie } from './media.mjs'
import { mkdtemp, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const s = await serve(0, { allowExport: true })
let browser
try {
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 960 } })
  page.setDefaultTimeout(7000)
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === s.url ? route.continue() : route.abort(),
  )
  await page.goto(s.url)
  const waitFor = async (selector, fragment) =>
    page.waitForFunction(
      ({ selector, fragment }) => document.querySelector(selector)?.textContent.includes(fragment),
      { selector, fragment },
    )
  const scrub = async (selector, x) =>
    page.locator(selector).evaluate((e, n) => {
      e.value = n
      e.dispatchEvent(new Event('input'))
    }, x)
  await waitFor('#newLabel', '36 px')
  await page.click('#play')
  await page.waitForFunction(() => Number(document.getElementById('scrub').value) > 90)
  await page.click('#play')
  await page.check('#guides')
  await scrub('#scrub', 96)
  assert.equal(await page.textContent('#timer'), '03.20')
  await page.uncheck('#guides')
  await page.fill('#title', '')
  assert.ok(await page.locator('#export').isDisabled())
  await page.click('[data-id=new-ridge]')
  assert.ok(await page.locator('#export').isEnabled())
  await page.click('[data-id=new-eclipse]')
  await page.selectOption('#source', 'personal')
  await waitFor('#reason', '还没有')
  assert.ok(await page.locator('#export').isDisabled())
  await scrub('#move', -160)
  await page.click('#accept')
  await waitFor('#teachHint', '1/2')
  await page.click('[data-id=new-ridge]')
  await scrub('#move', -136)
  await page.click('#accept')
  await waitFor('#toast', '已启用')
  await page.reload()
  await waitFor('#newLabel', '48 px')
  assert.equal(await page.inputValue('#source'), 'personal')
  await page.fill('#title', '再见日光')
  await page.fill('#caption', '一道细小的光\n从右边透了进来')
  await waitFor('#newLabel', '48 px')
  await page.click('[data-mode=fixed]')
  await waitFor('#newLabel', '16 px')
  await page.click('[data-mode=auto]')
  if (process.env.TEST_EXPORT === '1') {
    const download = page.waitForEvent('download', { timeout: 60000 })
    await page.click('#export')
    const file = await download
    const temp = await mkdtemp(join(tmpdir(), 'video-rsi-e2e-'))
    const result = join(temp, 'result.mp4')
    try {
      await file.saveAs(result)
      const probe = verifyMovie(result, 1280, 720)
      assert.equal(probe.frames, 150)
    } finally {
      await unlink(result).catch(() => {})
      await rmdir(temp)
    }
  }
  await page.click('[data-page=library]')
  await waitFor('#rules', '48 px')
  const exported = page.waitForEvent('download')
  await page.click('#bookJson')
  const saved = await exported
  await page.click('#undo')
  await waitFor('#rules', '尚未学到')
  await page.click('[data-page=compare]')
  await waitFor('#reason', '还没有')
  await page.click('[data-page=library]')
  page.once('dialog', (d) => d.accept())
  await page.setInputFiles('#file', await saved.path())
  await waitFor('#rules', '48 px')
  await page.click('[data-page=results]')
  assert.equal(await page.locator('#resultsTable tr').count(), 24)
  await page.locator('#resultsTable button').first().click()
  await waitFor('#newLabel', '36 px')
  assert.equal(await page.inputValue('#title'), '弧光初现')
  for (const width of [320, 390, 760, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    for (const name of ['compare', 'library', 'results']) {
      await page.click('[data-page=' + name + ']')
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        name + ' overflows at ' + width,
      )
    }
  }
  assert.deepEqual(problems, [])
  console.log(
    'Studio checks passed, including two accepted edits, persistence, import, undo and responsive replay.',
  )
} finally {
  if (browser) await browser.close()
  await s.close()
}
