import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import puppeteer from 'puppeteer-core'

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = resolve(process.env.OUT ?? '../docs/screenshots')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const LANGUAGE = process.env.LANG_CODE ?? 'en-IN'
const PHONE = process.env.PHONE ?? '9000000002'
const DESKTOP = process.env.DESKTOP === '1'
const APP = `${BASE}/app/`
const VIEWPORT = DESKTOP
  ? { width: 1440, height: 900, deviceScaleFactor: 1 }
  : { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const PREFIX = DESKTOP ? `desktop-${LANGUAGE}` : LANGUAGE
const STILL = '*{animation:none!important;transition:none!important;caret-color:transparent!important}'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function api(path, token, body, method = 'POST') {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return response.json()
}

async function turn(token, text) {
  const form = new FormData()
  form.append('text', text)
  form.append('language', LANGUAGE)
  form.append('speak', 'false')
  const response = await fetch(`${BASE}/v1/voice/turn`, { method: 'POST', body: form, headers: { Authorization: `Bearer ${token}` } })
  const cards = (await response.text())
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((event) => event.type === 'card' && event.card.status === 'proposed')
  for (const event of cards) await api(`/v1/cards/${event.card.id}/confirm`, token)
}

async function shot(page, name) {
  await page.addStyleTag({ content: STILL })
  await wait(250)
  await page.screenshot({ path: `${OUT}/${PREFIX}-${name}.png` })
  console.log('saved', name)
}

async function click(page, text) {
  await page.evaluate((label) => {
    const target = [...document.querySelectorAll('button, a')].find((node) => node.innerText.trim().includes(label))
    target?.click()
  }, text)
  await wait(500)
}

async function type(page, selector, value) {
  await page.evaluate(
    (sel, val) => {
      const el = document.querySelector(sel)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    },
    selector,
    value,
  )
}

async function patient(browser, t) {
  const page = await browser.newPage()
  await page.setViewport(VIEWPORT)
  await page.goto(APP)
  await page.evaluate((lang) => {
    localStorage.clear()
    localStorage.setItem('cr.language', JSON.stringify(lang))
  }, LANGUAGE)
  await page.reload()
  await wait(500)
  await shot(page, '01-splash')
  await wait(1300)
  await shot(page, '02-language')
  await click(page, t.continue)
  await type(page, 'input[inputmode=numeric]', PHONE)
  await shot(page, '03-login')
  await click(page, t.sendCode)
  await type(page, 'input[autocomplete=one-time-code]', '12345')
  await shot(page, '04-otp')
  await type(page, 'input[autocomplete=one-time-code]', '123456')
  await wait(1600)
  await shot(page, '05-onboarding-name')
  await type(page, '.field input', LANGUAGE === 'hi-IN' ? 'सुनीता' : 'Sunita')
  await click(page, t.continue)
  await type(page, '.field input', 'Pune')
  await shot(page, '06-onboarding-city')
  await click(page, t.continue)
  await click(page, t.topicPeriods)
  await click(page, t.topicPcos)
  await shot(page, '07-onboarding-topics')
  await click(page, t.continue)
  await shot(page, '08-onboarding-privacy')
  await click(page, t.letsBegin)
  await wait(1500)
  for (let step = 1; step <= 6; step += 1) {
    const open = await page.$('.tour-card')
    if (!open) break
    await wait(700)
    await shot(page, `09-tour-${step}`)
    await page.evaluate(() => [...document.querySelectorAll('.tour-card .btn')].pop().click())
  }

  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('cr.token')))
  await api('/v1/me', token, { city: 'Pune' }, 'PATCH')
  await turn(token, t.seedConcern)
  await turn(token, t.seedVisit)
  await turn(token, t.seedReminder)
  for (const day of ['2026-09-02', '2026-09-30', '2026-10-29']) await api('/v1/periods', token, { start_date: day, pain: 6 })
  await turn(token, t.seedPending)
  await page.reload()
  await wait(1800)
  await shot(page, '10-home')
  await page.evaluate((y) => window.scrollTo(0, y), DESKTOP ? 600 : 820)
  await shot(page, '11-home-tools')
  await page.evaluate(() => window.scrollTo(0, 0))

  await click(page, t.preferType)
  await wait(400)
  await type(page, '.composer input', t.seedChat)
  await page.click('.send')
  await wait(6000)
  await shot(page, '12-chat')
  await page.click('.chat-head .icon-btn')
  await wait(500)

  await page.evaluate(() => document.querySelector('[data-tour="talk"]').click())
  await wait(1500)
  await shot(page, '13-voice')
  await page.click('.voice-head .icon-btn')
  await wait(900)
  await shot(page, '22-mini-voice')
  await page.evaluate(() => document.querySelector('.mini-voice .clay')?.click())
  await wait(600)

  await page.evaluate(() => document.querySelector('[data-tour="hide"]').click())
  await wait(700)
  await shot(page, '23-hide')
  await page.evaluate(() => document.querySelector('[data-tour="hide"]').click())
  await wait(3200)

  for (const [label, name] of [
    [t.toolVisits, '14-visits'],
    [t.toolReminders, '15-reminders'],
    [t.toolCycle, '16-cycle'],
    [t.toolCareTeam, '17-care-team'],
    [t.toolClinics, '18-clinics'],
    [t.toolProfile, '19-profile'],
  ]) {
    await page.evaluate((text) => {
      const tool = [...document.querySelectorAll('.tool')].find((node) => node.innerText.includes(text))
      tool?.click()
    }, label)
    await wait(1400)
    if (await page.$('.tour-card')) {
      await wait(500)
      await shot(page, `${name}-guide`)
      await page.evaluate(() => document.querySelector('.tour-card .icon-btn')?.click())
      await wait(400)
      await page.evaluate(() => window.scrollTo(0, 0))
    }
    await shot(page, name)
    if (DESKTOP) await page.evaluate(() => [...document.querySelectorAll('.side-link')][0].click())
    else await page.click('.topbar .icon-btn')
    await wait(500)
  }
  await page.close()
}

async function coordinator(browser, t) {
  const page = await browser.newPage()
  await page.setViewport(VIEWPORT)
  const session = await api('/v1/auth/demo', null, { phone: '9000000001', code: '123456' })
  session.user = await api('/v1/me', session.token, { language: LANGUAGE, name: 'Priya' }, 'PATCH')
  await page.goto(APP)
  await page.evaluate(
    (s, lang) => {
      localStorage.setItem('cr.token', JSON.stringify(s.token))
      localStorage.setItem('cr.profile', JSON.stringify(s.user))
      localStorage.setItem('cr.language', JSON.stringify(lang))
      localStorage.setItem('cr.langDone', 'true')
    },
    session,
    LANGUAGE,
  )
  await page.reload()
  await wait(2200)
  await shot(page, '20-coordinator')
  await page.evaluate(() => document.querySelector('.card.tap.row')?.click())
  await wait(1500)
  await shot(page, '21-coordinator-task')
  await page.close()
}

const SEEDS = {
  'en-IN': {
    seedConcern: 'I have very painful periods for 3 months. Please save this, yes.',
    seedVisit: 'Book a gynaecologist video consult tomorrow at 11 am. Yes, book it.',
    seedReminder: 'Remind me to take my iron tablet every night at 9 pm for 30 days. Yes.',
    seedPending: 'I cannot go to the hospital because my children are at home.',
    seedChat: 'My periods are irregular and I have acne. What should I do?',
  },
  'hi-IN': {
    seedConcern: 'मुझे 3 महीने से पीरियड्स में बहुत दर्द है। हाँ, इसे सेव कर दो।',
    seedVisit: 'कल सुबह 11 बजे गायनेकोलॉजिस्ट से वीडियो कॉल पर मिलना है। हाँ, बुक कर दो।',
    seedReminder: 'रोज़ रात 9 बजे आयरन की गोली याद दिलाना, 30 दिन तक। हाँ।',
    seedPending: 'बच्चों की वजह से मैं अस्पताल नहीं जा पा रही।',
    seedChat: 'मेरे पीरियड्स अनियमित हैं और चेहरे पर दाने हैं। क्या करूँ?',
  },
}

const strings = await import(`../src/locales/${LANGUAGE === 'en-IN' ? 'en.ts' : `${LANGUAGE}.json`}`, {
  with: LANGUAGE === 'en-IN' ? undefined : { type: 'json' },
}).catch(() => null)

await mkdir(OUT, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=en-IN'],
})
const base = strings?.en ?? strings?.default ?? {}
const t = { ...base, ...SEEDS[LANGUAGE] }
try {
  await patient(browser, t)
  await coordinator(browser, t)
} finally {
  await browser.close()
}
