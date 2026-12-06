import type { StringKey } from './i18n'

export const slots = ['breakfast', 'lunch', 'snack', 'dinner'] as const
export const diets = ['vegetarian', 'vegan', 'eggs'] as const
export const goals = ['balanced', 'cycle', 'pregnancy', 'protein'] as const
export type MealSlot = typeof slots[number]
export type Diet = typeof diets[number]
export type MealGoal = typeof goals[number]

export const foods = {
  oats: { name: 'foodOats', protein: 16.89 },
  dal: { name: 'foodDal', protein: 9.02 },
  chana: { name: 'foodChana', protein: 8.86 },
  rice: { name: 'foodRice', protein: 2.69 },
  egg: { name: 'foodEgg', protein: 12.58 },
  curd: { name: 'foodCurd', protein: 3.47 },
  tofu: { name: 'foodTofu', protein: 17.27 },
  peanuts: { name: 'foodPeanuts', protein: 24.35 },
} as const

type Food = keyof typeof foods
type Ingredients = Partial<Record<Food, number>>
export type Meal = { name: StringKey; slot: MealSlot; ingredients: Ingredients; prep: StringKey; ironFocus?: boolean }

export const recipes = {
  'tofu-oats': { name: 'recipeTofuOats', slot: 'breakfast', ingredients: { oats: 45, tofu: 85 }, prep: 'recipeTofuOatsPrep' },
  'chana-breakfast': { name: 'recipeChanaBreakfast', slot: 'breakfast', ingredients: { chana: 135, peanuts: 12 }, prep: 'recipeChanaBreakfastPrep', ironFocus: true },
  'dal-oats': { name: 'recipeDalOats', slot: 'breakfast', ingredients: { oats: 40, dal: 110 }, prep: 'recipeDalOatsPrep', ironFocus: true },
  'curd-oats': { name: 'recipeCurdOats', slot: 'breakfast', ingredients: { oats: 45, curd: 150, peanuts: 12 }, prep: 'recipeCurdOatsPrep' },
  'egg-oats': { name: 'recipeEggOats', slot: 'breakfast', ingredients: { oats: 45, egg: 100 }, prep: 'recipeEggOatsPrep' },
  'dal-rice': { name: 'recipeDalRice', slot: 'lunch', ingredients: { dal: 165, rice: 120 }, prep: 'recipeDalRicePrep', ironFocus: true },
  'chana-rice': { name: 'recipeChanaRice', slot: 'lunch', ingredients: { chana: 170, rice: 120 }, prep: 'recipeChanaRicePrep', ironFocus: true },
  'tofu-rice': { name: 'recipeTofuRice', slot: 'lunch', ingredients: { tofu: 120, rice: 135 }, prep: 'recipeTofuRicePrep' },
  'curd-dal': { name: 'recipeCurdDal', slot: 'lunch', ingredients: { dal: 125, rice: 100, curd: 130 }, prep: 'recipeCurdDalPrep' },
  'egg-chana': { name: 'recipeEggChana', slot: 'lunch', ingredients: { egg: 100, chana: 90, rice: 100 }, prep: 'recipeEggChanaPrep' },
  'chana-snack': { name: 'recipeChanaSnack', slot: 'snack', ingredients: { chana: 100 }, prep: 'recipeChanaSnackPrep', ironFocus: true },
  'peanut-snack': { name: 'recipePeanutSnack', slot: 'snack', ingredients: { peanuts: 25 }, prep: 'recipePeanutSnackPrep' },
  'tofu-snack': { name: 'recipeTofuSnack', slot: 'snack', ingredients: { tofu: 75 }, prep: 'recipeTofuSnackPrep' },
  'curd-snack': { name: 'recipeCurdSnack', slot: 'snack', ingredients: { curd: 150, peanuts: 15 }, prep: 'recipeCurdSnackPrep' },
  'egg-snack': { name: 'recipeEggSnack', slot: 'snack', ingredients: { egg: 50 }, prep: 'recipeEggSnackPrep' },
  'khichdi': { name: 'recipeKhichdi', slot: 'dinner', ingredients: { dal: 155, rice: 100 }, prep: 'recipeKhichdiPrep', ironFocus: true },
  'tofu-dal': { name: 'recipeTofuDal', slot: 'dinner', ingredients: { tofu: 105, dal: 125, rice: 75 }, prep: 'recipeTofuDalPrep', ironFocus: true },
  'chana-stew': { name: 'recipeChanaStew', slot: 'dinner', ingredients: { chana: 160, rice: 90 }, prep: 'recipeChanaStewPrep', ironFocus: true },
  'curd-khichdi': { name: 'recipeCurdKhichdi', slot: 'dinner', ingredients: { dal: 120, rice: 95, curd: 135 }, prep: 'recipeCurdKhichdiPrep' },
  'egg-tofu': { name: 'recipeEggTofu', slot: 'dinner', ingredients: { egg: 100, tofu: 75, rice: 90 }, prep: 'recipeEggTofuPrep' },
} satisfies Record<string, Meal>

export type RecipeId = keyof typeof recipes
export type CustomRecipe = { title: string; preparation: string; ingredients: Ingredients }
export type PlannedMeal = { id: RecipeId; ingredients: Ingredients; custom?: CustomRecipe }
export type DayPlan = { diet: Diet; goal: MealGoal; target: number; meals: Record<MealSlot, PlannedMeal> }
export type Plans = Record<string, DayPlan>

export function protein(ingredients: Ingredients) {
  return Object.entries(foods).reduce((sum, [key, value]) => sum + (ingredients[key as Food] ?? 0) * value.protein / 100, 0)
}

export function mealOptions(slot: MealSlot, diet: Diet, goal: MealGoal) {
  return (Object.keys(recipes) as RecipeId[]).filter(id => {
    const meal: Meal = recipes[id]
    return meal.slot === slot && (!meal.ingredients.egg || diet === 'eggs') && (!meal.ingredients.curd || diet !== 'vegan')
  }).sort((first, second) => {
    const a: Meal = recipes[first]
    const b: Meal = recipes[second]
    if (goal === 'protein') return protein(b.ingredients) - protein(a.ingredients)
    if (goal === 'cycle') return Number(Boolean(b.ironFocus)) - Number(Boolean(a.ironFocus))
    if (goal === 'pregnancy') return Number(Boolean(b.ingredients.curd)) - Number(Boolean(a.ingredients.curd))
    return 0
  })
}

export function plannedRecipe(id: RecipeId): PlannedMeal {
  return { id, ingredients: { ...recipes[id].ingredients } }
}

export function makePlan(diet: Diet, goal: MealGoal, variation = 0): DayPlan {
  function choose(slot: MealSlot) {
    const ids = mealOptions(slot, diet, goal)
    return plannedRecipe(ids[variation % ids.length]!)
  }
  return { diet, goal, target: 0, meals: { breakfast: choose('breakfast'), lunch: choose('lunch'), snack: choose('snack'), dinner: choose('dinner') } }
}

export function chooseDiet(plan: DayPlan, diet: Diet): DayPlan {
  const fallback = makePlan(diet, plan.goal)
  const meals = { ...plan.meals }
  for (const slot of slots) {
    const item = meals[slot]
    if (item.custom ? (diet !== 'eggs' && !!item.ingredients.egg) || (diet === 'vegan' && !!item.ingredients.curd)
      : !mealOptions(slot, diet, plan.goal).includes(item.id)) meals[slot] = fallback.meals[slot]
  }
  return { ...plan, diet, meals }
}

export function shiftDay(day: string, amount: number): string {
  const value = new Date(`${day}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() + amount)
  return value.toISOString().slice(0, 10)
}
