import { prepareModel } from './offlineModels'
import type { AppView } from '../state'
import type { UiAction } from './types'

const root = 'https://huggingface.co/onnx-community/laya-multilingual-ONNX/resolve/46b77bbf5642fec5f14e540570228a8cbe8ab81f/'
const files = ['tokenizer.json', 'tokenizer_config.json', 'onnx/model_fp16.onnx', 'onnx/model_fp16.onnx_data'] as const


const options: { name: string; action?: UiAction }[] = [
  { name: 'calendar: open the period calendar', action: { type: 'open_cycle_view', panel: 'calendar' } },
  { name: 'diary: open the cycle diary', action: { type: 'open_cycle_view', panel: 'diary' } },
  { name: 'body: open the anatomical body map', action: { type: 'show_body_map' } },
  { name: 'reminders: show the reminders page', action: { type: 'navigate', screen: 'reminders' } },
  { name: 'profile: show the user profile', action: { type: 'navigate', screen: 'profile' } },
  { name: 'other: questions, health symptoms, external services, saving, editing or unknown intent' },
]

async function supportsLaya() {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu
  const adapter = await gpu?.requestAdapter()
  return Boolean(adapter?.features.has('shader-f16'))
}

export async function prepareOfflineLaya() {
  if (!await supportsLaya()) return undefined
  return prepareModel('laya-fp16-v1', Object.fromEntries(files.map(file => [file, root + file])))
}

async function loadLaya(path: string) {
  async function get(file: typeof files[number]) {
    const response = await fetch(path + file)
    if (!response.ok) throw new Error('Laya is not installed')
    return response
  }
  const [{ Tokenizer }, ort] = await Promise.all([
    import('@huggingface/tokenizers'), import('onnxruntime-web/webgpu'),
  ])
  const config = await (await get(files[1])).json()
  const tokenizer = new Tokenizer(await (await get(files[0])).json(), config)
  const graph = await (await get(files[2])).arrayBuffer()
  const weights = await (await get(files[3])).blob()
  const weightsUrl = URL.createObjectURL(weights)
  try {
    ort.env.wasm.numThreads = 1
    const model = await ort.InferenceSession.create(graph, {
      executionProviders: ['webgpu'],
      externalData: [{ path: 'model_fp16.onnx_data', data: weightsUrl }],
    })
    return { tokenizer, model, config, Tensor: ort.Tensor }
  } finally {
    URL.revokeObjectURL(weightsUrl)
  }
}

let loaded: ReturnType<typeof loadLaya> | undefined

function engine(path: string) {
  if (loaded) return loaded
  const task = loadLaya(path)
  loaded = task
  void task.catch(() => { if (loaded === task) loaded = undefined })
  return task
}

export async function layaNavigation(text: string, view?: AppView): Promise<UiAction | undefined> {
  const path = loaded ? undefined : await prepareOfflineLaya()
  if (!loaded && !path) return undefined
  const { tokenizer, model, config, Tensor } = await (loaded ?? engine(path!))
  const raw = (text: string) => tokenizer.encode(text, { add_special_tokens: false }).ids
  const encode = (text: string) => text.replaceAll(config.mask_token, ' ').split(/\s+/).filter(Boolean).flatMap(raw)
  const cls = raw(config.cls_token)[0]
  const sep = raw(config.sep_token)[0]
  const mask = raw(config.mask_token)[0]
  const ids = [cls, ...encode('choice question: Which screen does this user explicitly ask to open?'), sep]
  const markers: number[] = []
  for (const option of options) {
    markers.push(ids.length)
    ids.push(mask, ...encode(option.name).slice(0, 48))
  }
  ids.push(sep, ...encode(`Current screen: ${view?.route ?? 'home'}. Request: ${text.slice(0, 300)}`).slice(0, 256), sep)
  const int = (values: number[], dims: number[]) => new Tensor('int64', BigInt64Array.from(values, BigInt), dims)
  const output = await model.run({
    input_ids: int(ids, [1, ids.length]),
    attention_mask: int(ids.map(() => 1), [1, ids.length]),
    marker_pos: int(markers, [1, markers.length]),
    marker_mask: new Tensor('bool', Uint8Array.from(markers, () => 1), [1, markers.length]),
    qtype: int([0], [1]),
  })
  const logits = Array.from(output.logits.data as Float32Array)
  const peak = Math.max(...logits)
  const total = logits.reduce((sum, value) => sum + Math.exp(value - peak), 0)
  return 1 / total >= 0.85 ? options[logits.indexOf(peak)]?.action : undefined
}
