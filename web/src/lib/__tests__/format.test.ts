import { describe, expect, it } from 'vitest'
import { label, time12 } from '../format'
import { strings, suggestions } from '../i18n'

describe('format', () => {
  it('formats 24h times as 12h', () => {
    expect(time12('21:00')).toBe('9:00 PM')
    expect(time12('09:30')).toBe('9:30 AM')
    expect(time12('00:05')).toBe('12:05 AM')
  })

  it('humanises keys', () => {
    expect(label('mental_health')).toBe('Mental health')
  })
})

describe('i18n', () => {
  it('uses Hindi UI for Hindi and Marathi voices', () => {
    expect(strings('hi-IN').home).toBe('होम')
    expect(strings('mr-IN').home).toBe('होम')
    expect(strings('ta-IN').home).toBe('Home')
  })

  it('has the same keys in every UI language', () => {
    expect(Object.keys(strings('hi-IN')).sort()).toEqual(Object.keys(strings('en-IN')).sort())
    expect(suggestions('hi-IN')).toHaveLength(6)
  })
})
