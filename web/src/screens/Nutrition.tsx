import { ArrowRight, ChefHat, Coffee, ExternalLink, Leaf, Moon, Soup, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/TopBar'
import type { StringKey } from '../lib/i18n'
import { read, write } from '../lib/storage'
import type { UiAction } from '../lib/types'
import { useApp } from '../state'

type Navigation = Extract<UiAction, { type: 'navigate' }>
export type NutritionRequest = Pick<Navigation, 'meal' | 'diet'> | null
type Meal = NonNullable<Navigation['meal']>
type Diet = NonNullable<Navigation['diet']>

const meals = [
  ['breakfast', Sun, 'mealBreakfast', 'meal-breakfast'],
  ['lunch', Soup, 'mealLunch', 'meal-lunch'],
  ['snack', Coffee, 'mealSnack', 'meal-snack'],
  ['dinner', Moon, 'mealDinner', 'meal-dinner'],
] as const

const diets = [
  ['vegetarian', 'dietVegetarian'],
  ['vegan', 'dietVegan'],
  ['eggs', 'dietEggs'],
] as const

type Recipe = readonly [title: StringKey, steps: StringKey, dairy?: boolean, eggs?: boolean]
const recipes: Record<Meal, readonly Recipe[]> = {
  breakfast: [['mealIdli', 'mealIdliPrep'], ['mealPoha', 'mealPohaPrep'], ['mealEggToast', 'mealEggToastPrep', false, true]],
  lunch: [['mealDal', 'mealDalPrep'], ['mealChana', 'mealChanaPrep'], ['mealCurdRice', 'mealCurdRicePrep', true]],
  snack: [['mealFruitChana', 'mealFruitChanaPrep'], ['mealCurdFruit', 'mealCurdFruitPrep', true], ['mealCorn', 'mealCornPrep']],
  dinner: [['mealRoti', 'mealRotiPrep'], ['mealKhichdi', 'mealKhichdiPrep'], ['mealEggRoti', 'mealEggRotiPrep', false, true]],
}

const restricted = (recipe: Recipe, diet: Diet) => (recipe[2] && diet === 'vegan') || (recipe[3] && diet !== 'eggs')
const guideline = 'https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf#page=23'

export function Nutrition({ request }: { request: NutritionRequest }) {
  const { t, profile } = useApp()
  const preferenceKey = `cr.nutrition.diet.${profile?.id ?? 'guest'}`
  const [diet, setDiet] = useState<Diet>(() => request?.diet ?? read<Diet>(preferenceKey, 'vegetarian'))
  const [meal, setMeal] = useState<Meal>(request?.meal ?? 'breakfast')
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [, , label, image] = meals.find(([key]) => key === meal)!
  const options = recipes[meal].filter(item => !restricted(item, diet))
  const changeDiet = (value: Diet) => {
    setDiet(value)
    write(preferenceKey, value)
  }

  useEffect(() => {
    if (request?.meal) setMeal(request.meal)
    if (request?.diet) {
      setDiet(request.diet)
      write(preferenceKey, request.diet)
    }
  }, [request, preferenceKey])

  return <div className="page nutrition-page">
    <TopBar />
    <h1 className="display">{t.nutritionTitle}</h1>
    <div className="nutrition-intro">
      <Leaf size={25} /><div><h2>{t.nutritionPick}</h2><p>{t.nutritionIntro}</p></div>
    </div>
    <label className="nutrition-preference">{t.nutritionPreference}
      <select value={diet} onChange={event => changeDiet(event.target.value as Diet)}>
        {diets.map(([key, title]) => <option key={key} value={key}>{t[title]}</option>)}
      </select>
    </label>
    <nav className="nutrition-meals" aria-label={t.nutritionTitle}>
      {meals.map(([key, Icon, title]) => <button type="button" key={key} aria-pressed={meal === key} onClick={() => setMeal(key)}>
        <Icon size={17} />{t[title]}
      </button>)}
    </nav>
    <section className="nutrition-results" aria-label={t[label]}>
      <img className="nutrition-photo" src={`${import.meta.env.BASE_URL}discover/${diet === 'vegan' && meal === 'snack' ? 'meal-plant-snack' : image}.webp`} width="620" height="350" alt="" />
      <div className="nutrition-recipe-list">{options.map(option => <button type="button" key={option[0]} onClick={() => setRecipe(option)}>
        <ChefHat size={20} /><strong>{t[option[0]]}</strong><ArrowRight size={16} />
      </button>)}</div>
    </section>
    <a className="nutrition-source" href={guideline} target="_blank" rel="noreferrer">{t.nutritionSource} <ExternalLink size={14} /></a>
    <Sheet open={recipe !== null} onClose={() => setRecipe(null)}>
      {recipe && <div className="stack"><h2>{t[recipe[0]]}</h2><p>{t[recipe[1]]}</p></div>}
    </Sheet>
  </div>
}
