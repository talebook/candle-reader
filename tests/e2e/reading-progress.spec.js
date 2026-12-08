const { test, expect } = require('@playwright/test')
const { HARNESS_URL, readerProxy, waitForReaderRendered } = require('./helpers/reader')

async function goToNextChapter (page) {
  const reader = await readerProxy(page)
  await reader.evaluate(component => component.rendition.display('next.xhtml'))
  await expectChapter(page, 'next.xhtml')
}

async function expectChapter (page, href) {
  const reader = await readerProxy(page)
  await expect.poll(() => reader.evaluate(component => component.rendition.location?.start?.href)).toBe(href)
}

test('restores local progress after refreshing the browser', async ({ page }) => {
  await page.goto(`${HARNESS_URL}?progress=local`)
  await waitForReaderRendered(page)
  await goToNextChapter(page)

  await page.reload()
  await waitForReaderRendered(page)
  await expectChapter(page, 'next.xhtml')
})

test('restores hosted progress in a second browser context without reading its local progress', async ({ page, browser, baseURL }) => {
  let progress = {}
  const writes = []
  const routeProgress = route => {
    if (route.request().method() === 'POST') {
      progress = route.request().postDataJSON().progress
      writes.push(progress.cfi)
    }
    return route.fulfill({ json: { err: 'ok', progress } })
  }
  await page.route('**/api/test/progress', routeProgress)
  const hostUrl = `${HARNESS_URL}?progress=host`
  await page.goto(hostUrl)
  await waitForReaderRendered(page)
  const first = await readerProxy(page)
  const start = await first.evaluate(component => component.rendition.location.start.cfi)
  await goToNextChapter(page)
  await expect.poll(() => writes.length).toBe(1)

  const second = await browser.newContext({ baseURL })
  try {
    await second.addInitScript(cfi => localStorage.setItem('lastReadPosition_/tests/e2e/fixtures/audiobook/', cfi), start)
    await second.route('**/api/test/progress', routeProgress)
    const other = await second.newPage()
    await other.goto(hostUrl)
    await waitForReaderRendered(other)
    await expectChapter(other, 'next.xhtml')
    expect(writes).toHaveLength(1)
    expect(await other.evaluate(() => localStorage.getItem('lastReadPosition_/tests/e2e/fixtures/audiobook/'))).toBe(start)
  } finally {
    await second.close()
  }
})
