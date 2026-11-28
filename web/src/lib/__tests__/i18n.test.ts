import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '../../locales/en'
import { fmt, strings, suggestions } from '../i18n'

const dir = join(__dirname, '../../locales')
const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe('locales', () => {
  it('ships ten Indian languages besides English', () => {
    expect(files.length).toBe(10)
  })

  it.each(files)('%s translates every key and keeps placeholders', (file) => {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Record<string, string>
    expect(Object.keys(data).sort()).toEqual(Object.keys(en).sort())
    for (const [key, value] of Object.entries(data)) expect(placeholders(value)).toEqual(placeholders(en[key as keyof typeof en]))
  })

  it('falls back to English for unknown languages', () => {
    expect(strings('xx-IN').talkTo).toBe(en.talkTo)
    expect(strings('hi-IN').talkTo).not.toBe(en.talkTo)
  })

  it('fills placeholders', () => {
    expect(fmt(en.hello, { name: 'Asha' })).toBe('Hello, Asha.')
    expect(suggestions(strings('ta-IN'))).toHaveLength(6)
  })
})
