import { describe, expect, it } from 'vitest'
import { comparableMeasurements } from '../../components/ReportComparison'

const row = (name: string, value: string, unit: string) => ({ name, value, unit, source: '' })

describe('report comparison', () => {
  it('matches labels with the same unit without converting results', () => {
    const old = [row('Result A', '0', 'mg/L'), row('Result B', '7', 'g/L')]
    const recent = [row('result   a', '3', 'mg/L'), row('Result B', '7000', 'mg/L')]
    expect(comparableMeasurements(old, recent)).toEqual([{ first: old[0], second: recent[0] }])
  })

  it('requires unambiguous matches', () => {
    expect(comparableMeasurements([row('A', '1', 'U'), row('A', '2', 'U')], [row('A', '3', 'U')])).toEqual([])
  })
})
