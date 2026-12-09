import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import puppeteer from 'puppeteer-core'

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = process.env.API_URL ?? BASE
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
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return response.json()
}

async function form(path, token, fields) {
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.append(key, value)
  const response = await fetch(`${API}${path}`, { method: 'POST', body, headers: { Authorization: `Bearer ${token}` } })
  return response.text()
}

async function turn(token, text) {
  const events = (await form('/v1/voice/turn', token, { text, language: LANGUAGE, speak: 'false' }))
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  for (const event of events) {
    if (event.type === 'card' && event.card.status === 'proposed') await api(`/v1/cards/${event.card.id}/confirm`, token)
  }
}

async function shot(page, name) {
  await page.addStyleTag({ content: STILL })
  await wait(300)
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
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    },
    selector,
    value,
  )
}

async function session(browser, phone, profile) {
  const page = await browser.newPage()
  await page.setViewport(VIEWPORT)
  const login = await api('/v1/auth/demo', null, { phone, code: '123456' })
  const user = await api('/v1/me', login.token, { language: LANGUAGE, ...profile }, 'PATCH')
  await page.goto(APP)
  await page.evaluate(
    (token, me, lang) => {
      localStorage.clear()
      localStorage.setItem('cr.token', JSON.stringify(token))
      localStorage.setItem('cr.profile', JSON.stringify(me))
      localStorage.setItem('cr.language', JSON.stringify(lang))
      localStorage.setItem('cr.langDone', 'true')
      sessionStorage.setItem(`cr.arrived.${me.id}`, 'true')
    },
    login.token,
    user,
    LANGUAGE,
  )
  return { page, token: login.token }
}

async function open(page, query, settle = 2200) {
  await page.goto(`${APP}${query}`)
  await wait(settle)
  await page.evaluate(() => document.querySelector('.tour-card .icon-btn')?.click())
  await wait(300)
}

async function signIn(browser, t) {
  const page = await browser.newPage()
  await page.setViewport(VIEWPORT)
  await page.goto(APP)
  await page.evaluate((lang) => {
    localStorage.clear()
    sessionStorage.clear()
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
  await wait(5000)
  await shot(page, '05-arrival')
  await page.close()
}

async function patient(browser, t) {
  const { page, token } = await session(browser, PHONE, {
    name: LANGUAGE === 'hi-IN' ? 'सुनीता' : 'Sunita',
    city: 'Nagpur',
    gender: 'female',
    pregnant: true,
    due_date: new Date(Date.now() + 150 * 86400000).toISOString().slice(0, 10),
  })
  await turn(token, t.seedConcern)
  await turn(token, t.seedVisit)
  await turn(token, t.seedReminder)
  for (const day of ['2026-09-02', '2026-09-30', '2026-10-29']) await api('/v1/periods', token, { start_date: day, pain: 6 })
  await turn(token, t.seedPending)

  await open(page, '', 3000)
  await shot(page, '06-home')
  await page.evaluate(() => document.querySelector('[data-tour="hide"]')?.click())
  await wait(700)
  await shot(page, '07-hidden')
  await page.evaluate(() => document.querySelector('[data-tour="hide"]')?.click())
  await wait(600)

  await open(page, '?open=voice', 4000)
  await shot(page, '08-voice')

  await open(page, '?open=chat', 1500)
  await type(page, '.composer input:not([type=file])', t.seedChat)
  await page.click('.send')
  await wait(8000)
  await shot(page, '09-chat')

  for (const [query, name, settle] of [
    ['?open=body', '10-body', 6000],
    ['?open=visits', '11-visits'],
    ['?open=reminders', '12-reminders'],
    ['?open=cycle', '13-cycle'],
    ['?open=benefits', '14-benefits'],
    ['?open=doctor', '15-doctor-note', 4000],
    ['?open=providers', '16-providers', 12000],
    ['?open=documents', '18-documents'],
    ['?open=summary', '19-summary'],
    ['?open=nutrition', '20-nutrition', 3000],
    ['?open=care', '21-care-team'],
    ['?open=profile', '22-profile'],
  ]) {
    await open(page, query, settle)
    await shot(page, name)
  }

  await open(page, '?open=body', 6000)
  await page.evaluate((label) => {
    const target = [...document.querySelectorAll('.body-layer button')].find((node) => node.innerText.includes(label))
    target?.click()
  }, t.bodyOrgans)
  await wait(2500)
  await shot(page, '23-body-organs')

  await open(page, '?open=reminders', 1500)
  await page.evaluate(() => document.querySelector('.fab-orb')?.closest('button')?.click())
  await wait(1500)
  await shot(page, '24-mini-voice')
  await page.close()
}

async function coordinator(browser) {
  const { page } = await session(browser, '9000000001', { name: 'Priya' })
  await open(page, '', 3000)
  await shot(page, '30-coordinator')
  await page.evaluate(() => document.querySelector('.card.tap.row')?.click())
  await wait(1500)
  await shot(page, '31-coordinator-task')
  await page.close()
}

async function asha(browser, t) {
  const { page, token } = await session(browser, '9000000003', { name: 'Lata' })
  await form('/v1/asha/visits', token, { text: t.seedAsha, language: LANGUAGE })
  await open(page, '', 3000)
  await shot(page, '32-asha')
  await type(page, 'textarea', t.seedAshaDraft)
  await click(page, t.ashaReview)
  await wait(500)
  await click(page, t.ashaSave)
  await wait(8000)
  await shot(page, '33-asha-saved')
  await page.close()
}

const SEEDS = {
  'en-IN': {
    seedConcern: 'I have very painful periods for 3 months. Please save this, yes.',
    seedVisit: 'Book a gynaecologist video consult tomorrow at 11 am. Yes, book it.',
    seedReminder: 'Remind me to take my iron tablet every night at 9 pm for 30 days. Yes.',
    seedPending: 'I cannot go to the hospital because my children are at home.',
    seedChat: 'I feel very tired in my pregnancy. What should I eat?',
    seedAsha: 'Meena, Wardha, 7 months pregnant, swollen face and headache, BP high',
    seedAshaDraft: 'Rekha, Hinganghat, 5 months pregnant, missed last checkup, feels tired',
  },
  'hi-IN': {
    seedConcern: 'मुझे 3 महीने से पीरियड्स में बहुत दर्द है। हाँ, इसे सेव कर दो।',
    seedVisit: 'कल सुबह 11 बजे गायनेकोलॉजिस्ट से वीडियो कॉल पर मिलना है। हाँ, बुक कर दो।',
    seedReminder: 'रोज़ रात 9 बजे आयरन की गोली याद दिलाना, 30 दिन तक। हाँ।',
    seedPending: 'बच्चों की वजह से मैं अस्पताल नहीं जा पा रही।',
    seedChat: 'गर्भ में बहुत थकान रहती है। क्या खाऊँ?',
    seedAsha: 'मीना, वर्धा, 7 महीने गर्भ, चेहरे पर सूजन, सिर दर्द, बीपी ज़्यादा',
    seedAshaDraft: 'रेखा, हिंगणघाट, 5 महीने गर्भ, पिछली जाँच छूटी, थकान',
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
  await signIn(browser, t)
  await patient(browser, t)
  await coordinator(browser)
  await asha(browser, t)
} finally {
  await browser.close()
}
