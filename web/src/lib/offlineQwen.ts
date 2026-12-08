import { prepareModel } from './offlineModels'
import { vault } from './offlineStore'

const pack = 'qwen35-08b-gguf-v1'
const model = 'https://huggingface.co/bartowski/Qwen_Qwen3.5-0.8B-GGUF/resolve/f36b1ea49a332ede8fe5f389bbf5b3575ef71f48/Qwen_Qwen3.5-0.8B-Q4_K_M.gguf'

export function prepareOfflineQwen() {
  return prepareModel(pack, { 'qwen.gguf': model })
}

export async function offlineDraft(request: string, language: string, signal: AbortSignal, onPartial?: (text: string) => void) {
  if (signal.aborted) return undefined
  const path = await prepareOfflineQwen()
  if (!path || signal.aborted) return undefined
  const id = crypto.randomUUID()
  const cancel = () => { void vault.cancelDraft({ id }).catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  let listener: Awaited<ReturnType<typeof vault.addListener>> | undefined
  try {
    if (onPartial) {
      listener = await vault.addListener('draftProgress', update => {
        if (update.id === id && update.text && !signal.aborted) onPartial(update.text)
      }).catch(() => undefined)
    }
    if (signal.aborted) return undefined
    const result = await vault.draft({ id, request: request.slice(0, 900), language })
    return signal.aborted ? undefined : result.text
  } catch {
    return undefined
  } finally {
    signal.removeEventListener('abort', cancel)
    void listener?.remove().catch(() => undefined)
  }
}
