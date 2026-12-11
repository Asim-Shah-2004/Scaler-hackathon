type P = [number, number]
type Body = { head: P; sh: P; hip: P; arms: [P, P, P, P]; legs: [P, P, P, P]; wall?: boolean }

const POSES: Record<string, Body> = {
  anulom_vilom: { head: [60, 22], sh: [60, 33], hip: [60, 60], arms: [[50, 48], [49, 60], [69, 42], [62, 27]], legs: [[42, 68], [64, 72], [78, 68], [56, 72]] },
  bhramari: { head: [60, 22], sh: [60, 33], hip: [60, 60], arms: [[46, 30], [53, 22], [74, 30], [67, 22]], legs: [[42, 68], [64, 72], [78, 68], [56, 72]] },
  cat_cow: { head: [24, 40], sh: [34, 46], hip: [76, 44], arms: [[33, 59], [33, 74], [36, 59], [36, 74]], legs: [[76, 74], [98, 74], [79, 74], [101, 74]] },
  balasana: { head: [22, 68], sh: [36, 62], hip: [74, 58], arms: [[24, 72], [10, 74], [26, 74], [12, 76]], legs: [[50, 74], [80, 75], [52, 75], [82, 76]] },
  supta_baddha_konasana: { head: [14, 66], sh: [25, 70], hip: [62, 70], arms: [[40, 62], [52, 64], [42, 74], [54, 70]], legs: [[78, 50], [86, 72], [94, 58], [88, 72]] },
  baddha_konasana: { head: [60, 20], sh: [60, 31], hip: [60, 60], arms: [[52, 48], [58, 68], [68, 48], [62, 68]], legs: [[38, 64], [58, 71], [82, 64], [62, 71]] },
  bhujangasana: { head: [24, 38], sh: [32, 48], hip: [62, 70], arms: [[36, 62], [30, 74], [39, 62], [33, 75]], legs: [[82, 73], [104, 74], [82, 75], [104, 76]] },
  setu_bandhasana: { head: [12, 72], sh: [24, 70], hip: [56, 48], arms: [[36, 74], [48, 75], [38, 75], [50, 76]], legs: [[74, 46], [76, 75], [77, 47], [79, 76]] },
  paschimottanasana: { head: [76, 50], sh: [64, 50], hip: [38, 70], arms: [[78, 58], [94, 70], [80, 60], [96, 71]], legs: [[66, 73], [100, 73], [66, 75], [100, 75]] },
  ardha_matsyendrasana: { head: [58, 20], sh: [60, 31], hip: [60, 60], arms: [[72, 40], [80, 50], [48, 44], [44, 62]], legs: [[78, 44], [68, 70], [40, 70], [64, 73]] },
  pawanmuktasana: { head: [14, 66], sh: [25, 70], hip: [58, 70], arms: [[40, 54], [56, 48], [42, 56], [58, 50]], legs: [[52, 44], [70, 54], [55, 46], [73, 56]] },
  viparita_karani: { head: [18, 70], sh: [30, 72], hip: [70, 72], arms: [[40, 76], [50, 78], [24, 78], [14, 79]], legs: [[70, 46], [70, 18], [73, 46], [73, 18]], wall: true },
  tadasana: { head: [60, 12], sh: [60, 23], hip: [60, 50], arms: [[55, 36], [54, 49], [65, 36], [66, 49]], legs: [[57, 64], [57, 78], [63, 64], [63, 78]] },
  vrikshasana: { head: [60, 18], sh: [60, 29], hip: [60, 52], arms: [[50, 18], [60, 6], [70, 18], [60, 6]], legs: [[60, 65], [60, 78], [76, 58], [62, 62]] },
  virabhadrasana_2: { head: [60, 16], sh: [60, 27], hip: [60, 50], arms: [[42, 27], [24, 27], [78, 27], [96, 27]], legs: [[40, 60], [36, 78], [76, 64], [94, 78]] },
  malasana: { head: [60, 32], sh: [60, 43], hip: [60, 64], arms: [[48, 54], [60, 47], [72, 54], [60, 47]], legs: [[42, 58], [52, 78], [78, 58], [68, 78]] },
  surya_namaskar: { head: [57, 20], sh: [60, 31], hip: [63, 54], arms: [[54, 17], [51, 6], [58, 17], [56, 6]], legs: [[62, 66], [62, 78], [65, 66], [65, 78]] },
  shavasana: { head: [12, 70], sh: [24, 73], hip: [62, 73], arms: [[38, 77], [52, 78], [38, 69], [52, 70]], legs: [[82, 74], [104, 75], [82, 77], [104, 79]] },
}

const line = (a: P, b: P, c: P) => `M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${c[0]} ${c[1]}`

export function PoseFigure({ pose, size = 120 }: { pose: string; size?: number }) {
  const b = POSES[pose] ?? POSES.tadasana
  const [ea, ha, eb, hb] = b.arms
  const [ka, fa, kb, fb] = b.legs
  return (
    <svg className="pose-figure" viewBox="0 0 120 86" width={size} height={size * 0.72} aria-hidden="true">
      <rect x="4" y="79" width="112" height="4" rx="2" className="pose-mat" />
      {b.wall && <rect x="78" y="4" width="4" height="76" rx="2" className="pose-mat" />}
      <g className="pose-far" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5.5">
        <path d={line(b.sh, eb, hb)} />
        <path d={line(b.hip, kb, fb)} />
      </g>
      <g className="pose-near" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="6.5">
        <path d={`M${b.sh[0]} ${b.sh[1]} L${b.hip[0]} ${b.hip[1]}`} strokeWidth="9" />
        <path d={line(b.hip, ka, fa)} />
        <path d={line(b.sh, ea, ha)} />
      </g>
      <circle cx={b.head[0]} cy={b.head[1]} r="6.5" className="pose-head" />
    </svg>
  )
}
