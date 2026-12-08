import { Capacitor } from '@capacitor/core'
import { offlineEnabled, vault } from './offlineStore'

export async function prepareModel(pack: string, files: Record<string, string>): Promise<string | undefined> {
  if (!offlineEnabled) return undefined
  const { ready, path } = await vault.prepareModel({ pack, names: Object.keys(files), urls: Object.values(files) })
  return ready && path ? Capacitor.convertFileSrc(path) + '/' : undefined
}
