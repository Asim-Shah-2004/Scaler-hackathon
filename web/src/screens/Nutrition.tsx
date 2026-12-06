import { CalendarDays, ChevronLeft, ChevronRight, Leaf, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { MealPhoto } from '../components/MealPhoto'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/TopBar'
import { todayIso, when } from '../lib/format'
import { chooseDiet, diets, foods, goals, makePlan, mealOptions, plannedRecipe, protein, recipes, shiftDay, slots, type DayPlan, type Diet, type MealGoal, type MealSlot, type Plans } from '../lib/mealPlan'
import { read, write } from '../lib/storage'
import type { UiAction } from '../lib/types'
import { useApp } from '../state'

type Navigation = Extract<UiAction, { type: 'navigate' }>
export type NutritionRequest = Pick<Navigation, 'meal' | 'diet' | 'nutrition_goal' | 'plan_day' | 'plan_action' | 'plan_option' | 'portions' | 'protein_target' | 'meal_brief'> | null

const images = { breakfast: 'meal-breakfast', lunch: 'meal-lunch', snack: 'meal-plant-snack', dinner: 'meal-dinner' } as const
const source = 'https://fdc.nal.usda.gov/'
const pregnancySource = 'https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/'
const guidance = 'https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI24thJune2024fin.pdf#page=23'
const inRange = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(new Date(day).getTime())

export function Nutrition({ request }: { request: NutritionRequest }) {
  const { t, profile, home, language } = useApp()
  const storage = `cr.nutrition.plans.${profile?.id ?? 'guest'}`
  const preferred = `cr.nutrition.diet.${profile?.id ?? 'guest'}`
  const today = todayIso()
  const [plans, setPlans] = useState<Plans>(() => read(storage, {}))
  const [day, setDay] = useState(today)
  const [meal, setMeal] = useState<MealSlot>('breakfast')
  const [cursor, setCursor] = useState(0)
  const [edit, setEdit] = useState(false)
  const [brief, setBrief] = useState('')
  const [drafting, setDrafting] = useState<'idle' | 'loading' | 'ready' | 'error' | 'noMatch'>('idle')
  const [proposal, setProposal] = useState<{ date: string; plan: DayPlan; slots: MealSlot[] }>()
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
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

  async function draftPlan(date: string, base: DayPlan, text: string, slot?: MealSlot) {
    job.current?.abort()
    const controller = new AbortController()
    job.current = controller
    setProposal(undefined)
    setBrief(text)
    setDrafting('loading')
    try {
      const { meals } = await api.draftMealPlan({
        brief: text.trim(), diet: base.diet, focus: base.goal, slot, language,
        current: Object.fromEntries(slots.map(key => [key, base.meals[key].ingredients])),
      }, controller.signal)
      if (controller.signal.aborted) return
      const updated = { ...base.meals }
      const changed = slots.filter(key => meals[key])
      for (const key of changed) {
        const custom = meals[key]!
        updated[key] = { ...updated[key], ingredients: custom.ingredients, custom }
      }
      setProposal({ date, plan: { ...base, meals: updated }, slots: changed })
      setDrafting('ready')
    } catch (error) {
      if (!controller.signal.aborted) setDrafting(error instanceof ApiError && error.status === 422 ? 'noMatch' : 'error')
    }
  }

  function selectDate(date: string) {
    if (!inRange(date)) return
    setDay(date)
    setCursor(0)
    setEdit(false)
    setProposal(undefined)
    job.current?.abort()
    setDrafting('idle')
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
    if (request.meal_brief) {
      setDay(date)
      setMeal(slot)
      void draftPlan(date, next, request.meal_brief, request.meal)
      return
    }
    if (request.protein_target != null) next.target = request.protein_target
    const list = mealOptions(slot, next.diet, next.goal)
    const previous = date === day && slot === meal ? cursor % list.length : 0
    const jump = request.plan_action === 'next' ? 1 : request.plan_action === 'previous' ? -1 : 0
    const position = request.plan_option != null ? request.plan_option - 1 : (previous + jump + list.length) % list.length
    const option = list[position]
    if (request.plan_action === 'pick' && option) next.meals = { ...next.meals, [slot]: plannedRecipe(option) }
    if (request.portions != null) {
      const value = next.meals[slot]
      const scaled = Object.fromEntries(Object.entries(value.custom?.ingredients ?? recipes[value.id].ingredients).map(([key, amount]) => [key, Math.round(amount * request.portions!)]))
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
    <TopBar />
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

    <section className="meal-custom">
      <form onSubmit={event => { event.preventDefault(); void draftPlan(day, plan, brief) }}>
        <label className="workspace-field">{t.mealCustomTitle}
          <textarea value={brief} onChange={event => setBrief(event.target.value)} placeholder={t.mealCustomExample} rows={2} maxLength={420} />
        </label>
        <button className="btn" type="submit" disabled={brief.trim().length < 3 || drafting === 'loading'}><Sparkles size={16} />{t.mealCreateDraft}</button>
      </form>
      <div role="status">{drafting === 'loading' ? t.mealDraftLoading : drafting === 'error' ? t.mealDraftError : drafting === 'noMatch' ? t.mealDraftNoMatch : ''}</div>
      {proposal && <div className="meal-draft private">
        <h2>{t.mealReviewDraft} · {when(proposal.date, language)}</h2>
        {proposal.slots.map((key, index) => {
          const item = proposal.plan.meals[key]
          return <article key={key} style={{ animationDelay: `${index * 110}ms` }}>
            <MealPhoto ingredients={item.ingredients} />
            <div><small>{mealLabels[key]} · {fmtProtein(protein(item.ingredients))} g</small><strong>{item.custom?.title}</strong><p>{item.custom?.preparation}</p></div>
          </article>
        })}
        <div className="row"><button className="btn" onClick={() => { store(proposal.date, proposal.plan); setProposal(undefined); setDrafting('idle') }}>{t.save}</button>
          <button className="btn ghost" onClick={() => { setProposal(undefined); setDrafting('idle') }}>{t.mealDiscardDraft}</button></div>
      </div>}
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
      <div><small>{when(day, language)} · {mealLabels[meal]}</small><strong>{selected.custom?.title ?? t[recipes[selected.id].name]}</strong></div>
      <button className="btn ghost sm" type="button" onClick={() => setEdit(true)}>{t.edit}</button>
      {selected.custom && <p>{selected.custom.preparation}</p>}
    </section>
    <article className="meal-swipe" key={previewId}
      onTouchStart={event => { swipe.current = event.touches[0]?.clientX ?? null }}
      onTouchEnd={event => {
        const end = event.changedTouches[0]?.clientX
        if (end != null && swipe.current != null && Math.abs(end - swipe.current) > 45)
          setCursor(current => (current + (end < swipe.current! ? 1 : -1) + options.length) % options.length)
        swipe.current = null
      }}>
      <MealPhoto ingredients={preview.ingredients} fallback={`${import.meta.env.BASE_URL}discover/${images[meal]}.webp`} />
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
        <h2>{t.mealIngredients}</h2><strong>{selected.custom?.title ?? t[recipes[selected.id].name]} · {fmtProtein(protein(selected.ingredients))} g</strong>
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
