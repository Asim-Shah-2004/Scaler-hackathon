import { Utensils } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CustomRecipe } from '../lib/mealPlan'

const titles: Record<string, string> = {
  oats: 'Oatmeal', dal: 'Dal', chana: 'Chana masala', rice: 'Cooked rice',
  egg: 'Boiled egg', curd: 'Yogurt', tofu: 'Tofu', peanuts: 'Peanut',
}
type Photo = { thumbnail: { source: string }; content_urls: { desktop: { page: string } } }
const photos = new Map<string, Promise<Photo | null>>()

function photoFor(title: string) {
  const saved = photos.get(title)
  if (saved) return saved
  const next = fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replaceAll(' ', '_')))
    .then(response => response.ok ? response.json() as Promise<Photo> : null)
    .then(result => result?.thumbnail?.source.startsWith('https://upload.wikimedia.org/') ? result : null)
    .catch(() => null)
  photos.set(title, next)
  return next
}

export function MealPhoto({ ingredients, fallback }: { ingredients: CustomRecipe['ingredients']; fallback?: string }) {
  const active = Object.entries(ingredients).filter(([, grams]) => grams > 0)
  active.sort((a, b) => {
    if (a[0] === 'rice' && b[0] !== 'rice') return 1
    if (b[0] === 'rice' && a[0] !== 'rice') return -1
    return b[1] - a[1]
  })
  const title = titles[active[0]?.[0] ?? '']
  const [photo, setPhoto] = useState<{ title: string; data: Photo }>()
  useEffect(() => {
    if (!title) return
    let live = true
    void photoFor(title).then(data => { if (data && live) setPhoto({ title, data }) })
    return () => { live = false }
  }, [title])
  const source = photo?.title === title ? photo.data : undefined
  return <figure className="meal-photo">
    {source || fallback ? <img src={source?.thumbnail.source ?? fallback} width="620" height="350" alt="" loading="lazy" /> : <Utensils size={22} aria-hidden />}
    {source && <figcaption><a href={source.content_urls.desktop.page} target="_blank" rel="noreferrer">{title} · Wikimedia</a></figcaption>}
  </figure>
}
