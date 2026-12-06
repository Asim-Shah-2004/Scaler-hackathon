import { describe, expect, it } from 'vitest'
import { chooseDiet, makePlan, mealOptions, protein, shiftDay, slots } from '../mealPlan'

describe('meal planner', () => {
  it('calculates estimates from ingredient weights and recalculates after a portion change', () => {
    expect(protein({ dal: 100, egg: 50 })).toBeCloseTo(15.31)
    expect(protein({ dal: 200, egg: 100 })).toBeCloseTo(30.62)
  })

  it('offers at least three plant-based options for every meal slot', () => {
    for (const slot of slots) expect(mealOptions(slot, 'vegan', 'pregnancy').length).toBeGreaterThanOrEqual(3)
  })

  it('excludes eggs and milk when switching a plan to plant-based', () => {
    const source = makePlan('eggs', 'protein')
    const vegan = chooseDiet(source, 'vegan')
    expect(Object.values(vegan.meals).every(meal => !('egg' in meal.ingredients || 'curd' in meal.ingredients))).toBe(true)
  })

  it('moves through calendar boundaries in local day units', () => {
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31')
  })
})
