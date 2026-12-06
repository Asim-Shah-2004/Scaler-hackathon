import { CalendarDays, ChevronLeft, ChevronRight, AudioLines, Leaf } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/TopBar'
import { todayIso, when } from '../lib/format'
import { chooseDiet, diets, foods, goals, makePlan, mealOptions, plannedRecipe, protein, recipes, shiftDay, slots, type DayPlan, type Diet, type MealGoal, type MealSlot, type Plans } from '../lib/mealPlan'
import { read, write } from '../lib/storage'
import type { UiAction } from '../lib/types'
import { useApp } from '../state'

type Navigation = Extract<UiAction, { type: 'navigate' }>
export type NutritionRequest = Pick<Navigation, 'meal' | 'diet' | 'nutrition_goal' | 'plan_day' | 'plan_action' | 'plan_option' | 'portions' | 'protein_target'> | null

const images = { breakfast: 'meal-breakfast', lunch: 'meal-lunch', snack: 'meal-plant-snack', dinner: 'meal-dinner' } as const
const source = 'https://fdc.nal.usda.gov/'
const pregnancySource = 'https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/'
const guidance = 'https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf#page=23'
const inRange = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(new Date(day).getTime())

export function Nutrition({ request }: { request: NutritionRequest }) {
  const { t, profile, home, language, open } = useApp()
  const storage = `cr.nutrition.plans.${profile?.id ?? 'guest'}`
  const preferred = `cr.nutrition.diet.${profile?.id ?? 'guest'}`
  const today = todayIso()
  const [plans, setPlans] = useState<Plans>(() => read(storage, {}))
  const [day, setDay] = useState(today)
  const [meal, setMeal] = useState<MealSlot>('breakfast')
  const [cursor, setCursor] = useState(0)
  const [edit, setEdit] = useState(false)
  const swipe = useRef<number | null>(null)
  const applied = useRef<NutritionRequest>(null)
  const mealLabels = { breakfast: t.mealBreakfast, lunch: t.mealLunch, snack: t.mealSnack, dinner: t.mealDinner }
  const dietLabels = { vegetarian: t.dietVegetarian, vegan: t.dietVegan, eggs: t.dietEggs }
  const goalLabels = { balanced: t.mealBalanced, cycle: t.mealCycle, pregnancy: t.mealPregnancy, protein: t.mealProteinFocus }
  const contextText = { balanced: t.mealBalancedHint, cycle: t.mealCycleHint, pregnancy: t.mealPregnancyHint, protein: t.mealProteinHint }

  function defaultPlan(date: string) {
    const logged = home?.periods.some(period => period.start_date <= date && date <= (period.end_date ?? period.start_date))
    return makePlan(read<Diet>(preferred, 'vegetarian'), profile?.pregnant ? 'pregnancy' : logged ? 'cycle' : 'balanced')
  }

  const plan: DayPlan = plans[day] ?? defaultPlan(day)
  const options = mealOptions(meal, plan.diet, plan.goal)
  const previewId = options[cursor % options.length]!
  const preview = recipes[previewId]
  const selected = plan.meals[meal]
  const monday = shiftDay(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7))
  const total = slots.reduce((sum, key) => sum + protein(plan.meals[key].ingredients), 0)
  const fmtProtein = (value: number) => new Intl.NumberFormat(language === 'od-IN' ? 'or-IN' : language, { maximumFractionDigits: 1 }).format(value)

  function store(date: string, next: DayPlan) {
    const updated = { ...plans, [date]: next }
    setPlans(updated)
    write(storage, updated)
  }

  function selectDate(date: string) {
    if (!inRange(date)) return
    setDay(date)
    setCursor(0)
    setEdit(false)
  }

  function chooseSlot(slot: MealSlot) {
    setMeal(slot)
    setCursor(0)
  }

  useEffect(() => {
    if (!request || applied.current === request) return
    applied.current = request
    const date = request.plan_day ?? day
    const slot = request.meal ?? meal
    if (!inRange(date)) return
    const original = plans[date] ?? defaultPlan(date)
    const next = request.diet ? chooseDiet(original, request.diet) : { ...original }
    if (request.nutrition_goal) next.goal = request.nutrition_goal
    if (request.protein_target != null) next.target = request.protein_target
    const list = mealOptions(slot, next.diet, next.goal)
    const previous = date === day && slot === meal ? cursor % list.length : 0
    const jump = request.plan_action === 'next' ? 1 : request.plan_action === 'previous' ? -1 : 0
    const position = request.plan_option != null ? request.plan_option - 1 : (previous + jump + list.length) % list.length
    const option = list[position]
    if (request.plan_action === 'pick' && option) next.meals = { ...next.meals, [slot]: plannedRecipe(option) }
    if (request.portions != null) {
      const value = next.meals[slot]
      const scaled = Object.fromEntries(Object.entries(recipes[value.id].ingredients).map(([key, amount]) => [key, Math.round(amount * request.portions!)]))
      next.meals = { ...next.meals, [slot]: { ...value, ingredients: scaled } }
    }
    if (request.diet || request.nutrition_goal || request.protein_target != null || request.portions != null || request.plan_action === 'pick') store(date, next)
    if (request.diet) write(preferred, request.diet)
    setDay(date)
    setMeal(slot)
    setCursor(option ? position : previous)
    if (request.plan_action === 'edit') setEdit(true)
  })

  return <div className="page nutrition-page meal-planner">
    <TopBar right={<button className="icon-btn" type="button" onClick={() => open({ kind: 'voice' })} aria-label={t.askSakhi}><AudioLines size={19} /></button>} />
    <h1 className="display">{t.nutritionTitle}</h1>
    <section className="meal-week">
      <div className="meal-week-nav">
        <button className="icon-btn" type="button" aria-label={t.back} onClick={() => selectDate(shiftDay(day, -7))}><ChevronLeft size={17} /></button>
        <label className="meal-date"><CalendarDays size={19} /><input type="date" aria-label={t.startDate} value={day} onChange={event => selectDate(event.target.value)} /></label>
        <button className="icon-btn" type="button" aria-label={t.next} onClick={() => selectDate(shiftDay(day, 7))}><ChevronRight size={17} /></button>
      </div>
      <div className="meal-week-days">
        {Array.from({ length: 7 }, (_, index) => shiftDay(monday, index)).map(date => <button
          type="button" key={date} data-day={date} aria-pressed={date === day} onClick={() => selectDate(date)}
        ><small>{new Date(date + 'T12:00:00Z').toLocaleDateString(language === 'od-IN' ? 'or-IN' : language, { weekday: 'short' })}</small><strong>{Number(date.slice(8))}</strong>{plans[date] && <span />}</button>)}
      </div>
    </section>

    <section className="meal-protein private">
      <Leaf size={22} /><div><small>{t.mealDailyProtein}</small><strong>{fmtProtein(total)} g</strong></div>
      <label>{t.mealOwnTarget}<input type="number" inputMode="numeric" min={0} max={300} value={plan.target || ''} placeholder="—"
        onChange={event => { const n = Number(event.target.value); if (n >= 0 && n <= 300) store(day, { ...plan, target: n }) }} /></label>
      {plan.target > 0 && <progress aria-label={t.mealDailyProtein} max={plan.target} value={Math.min(total, plan.target)} />}
    </section>

    <div className="meal-controls">
      <label className="nutrition-preference">{t.nutritionPreference}<select value={plan.diet} onChange={event => {
        const value = event.target.value as Diet
        store(day, chooseDiet(plan, value)); write(preferred, value); setCursor(0)
      }}>{diets.map(value => <option key={value} value={value}>{dietLabels[value]}</option>)}</select></label>
      <label className="nutrition-preference">{t.mealFocus}<select value={plan.goal} onChange={event => {
        store(day, { ...plan, goal: event.target.value as MealGoal }); setCursor(0)
      }}>{goals.map(value => <option key={value} value={value}>{goalLabels[value]}</option>)}</select></label>
    </div>
    <p className="meal-context">{contextText[plan.goal]} {plan.goal === 'pregnancy' && <a href={pregnancySource} target="_blank" rel="noreferrer">{t.cycleLearnMore}</a>}</p>

    <div className="meal-plan-options">
      <span>{t.mealPlanIdeas}</span>
      {[0, 1, 2].map(index => <button className="btn ghost sm" key={index} type="button" onClick={() => {
        store(day, { ...makePlan(plan.diet, plan.goal, index), target: plan.target }); setCursor(0)
      }}>{index + 1}</button>)}
    </div>
    <nav className="nutrition-meals" aria-label={t.nutritionTitle}>
      {slots.map(slot => <button key={slot} type="button" aria-pressed={slot === meal} onClick={() => chooseSlot(slot)}>
        <span>{mealLabels[slot]}</span><strong>{fmtProtein(protein(plan.meals[slot].ingredients))} g</strong>
      </button>)}
    </nav>
    <section className="meal-selected private">
      <div><small>{when(day, language)} · {mealLabels[meal]}</small><strong>{t[recipes[selected.id].name]}</strong></div>
      <button className="btn ghost sm" type="button" onClick={() => setEdit(true)}>{t.edit}</button>
    </section>
    <article className="meal-swipe" key={previewId}
      onTouchStart={event => { swipe.current = event.touches[0]?.clientX ?? null }}
      onTouchEnd={event => {
        const end = event.changedTouches[0]?.clientX
        if (end != null && swipe.current != null && Math.abs(end - swipe.current) > 45)
          setCursor(current => (current + (end < swipe.current! ? 1 : -1) + options.length) % options.length)
        swipe.current = null
      }}>
      <img src={`${import.meta.env.BASE_URL}discover/${images[meal]}.webp`} alt="" width="620" height="350" />
      <div className="meal-swipe-content">
        <small>{cursor % options.length + 1} / {options.length} · {fmtProtein(protein(preview.ingredients))} g</small>
        <h2>{t[preview.name]}</h2><p>{t[preview.prep]}</p>
        <div className="meal-swipe-actions">
          <button className="icon-btn" type="button" aria-label={t.back} onClick={() => setCursor((cursor + options.length - 1) % options.length)}><ChevronLeft size={19} /></button>
          <button className="btn" type="button" onClick={() => store(day, { ...plan, meals: { ...plan.meals, [meal]: plannedRecipe(previewId) } })}>{t.mealUseOption}</button>
          <button className="icon-btn" type="button" aria-label={t.next} onClick={() => setCursor((cursor + 1) % options.length)}><ChevronRight size={19} /></button>
        </div>
      </div>
    </article>

    <p className="meal-context">{t.mealEstimate}<br /><a href={source} target="_blank" rel="noreferrer">USDA FoodData Central</a> · <a href={guidance} target="_blank" rel="noreferrer">ICMR–NIN</a></p>
    <Sheet open={edit} onClose={() => setEdit(false)} label={t.mealIngredients}>
      <section className="stack meal-portions">
        <h2>{t.mealIngredients}</h2><strong>{t[recipes[selected.id].name]} · {fmtProtein(protein(selected.ingredients))} g</strong>
        {Object.keys(selected.ingredients).map(key => {
          const food = key as keyof typeof foods
          return <label key={key}>{t[foods[food].name]} (g)
            <input type="number" min={0} max={1500} value={selected.ingredients[food] ?? 0} onChange={event => {
              const grams = Number(event.target.value)
              if (grams >= 0 && grams <= 1500) store(day, { ...plan, meals: { ...plan.meals, [meal]: { ...selected, ingredients: { ...selected.ingredients, [food]: grams } } } })
            }} />
          </label>
        })}
        <button className="btn" onClick={() => setEdit(false)}>{t.save}</button>
      </section>
    </Sheet>
  </div>
}
