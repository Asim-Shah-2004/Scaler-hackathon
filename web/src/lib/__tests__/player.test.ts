import { describe, expect, it, vi } from 'vitest'
import { SpeechPlayer } from '../player'

describe('SpeechPlayer', () => {
  it('reports idle immediately when a turn has no speech', () => {
    const player = new SpeechPlayer()
    const idle = vi.fn()
    player.onIdle = idle
    player.finish()
    expect(idle).toHaveBeenCalledOnce()
    expect(player.busy).toBe(false)
  })

  it('stays busy while text is queued but audio has not arrived', () => {
    const player = new SpeechPlayer()
    player.text(0, 'नमस्ते')
    expect(player.busy).toBe(true)
    player.reset()
    expect(player.busy).toBe(false)
  })

  it('finishes a reply when its audio never arrives', async () => {
    const player = new SpeechPlayer()
    const idle = vi.fn()
    player.onIdle = idle
    player.text(0, 'The period log is open.')
    player.finish()
    await vi.waitFor(() => expect(idle).toHaveBeenCalledOnce())
    expect(player.busy).toBe(false)
  })
})
