import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playChime, resetChimeForTests } from './chime'

interface FakeOscillator {
  type: OscillatorType
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> }
  connect: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
}

interface FakeGain {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>
  }
  connect: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
}

let instances: FakeAudioContext[] = []
let initialState: AudioContextState = 'running'

class FakeAudioContext {
  state: AudioContextState = initialState
  currentTime = 0
  destination = {}
  resume = vi.fn().mockResolvedValue(undefined)
  oscillators: FakeOscillator[] = []
  gains: FakeGain[] = []

  constructor() {
    instances.push(this)
  }

  createOscillator(): FakeOscillator {
    const oscillator: FakeOscillator = {
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }
    this.oscillators.push(oscillator)
    return oscillator
  }

  createGain(): FakeGain {
    const gain: FakeGain = {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }
    this.gains.push(gain)
    return gain
  }
}

beforeEach(() => {
  instances = []
  initialState = 'running'
  vi.stubGlobal('AudioContext', FakeAudioContext)
})

afterEach(() => {
  resetChimeForTests()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('playChime', () => {
  it('plays one short tone', () => {
    playChime()

    expect(instances).toHaveLength(1)
    expect(instances[0].oscillators).toHaveLength(1)
    const [oscillator] = instances[0].oscillators
    expect(oscillator.connect).toHaveBeenCalled()
    expect(oscillator.start).toHaveBeenCalledTimes(1)
    expect(oscillator.stop).toHaveBeenCalledTimes(1)
  })

  it('reuses one AudioContext across chimes', () => {
    playChime()
    playChime()

    expect(instances).toHaveLength(1)
    expect(instances[0].oscillators).toHaveLength(2)
  })

  it('resumes a suspended context', () => {
    initialState = 'suspended'

    playChime()

    expect(instances).toHaveLength(1)
    expect(instances[0].resume).toHaveBeenCalledTimes(1)
  })

  it('does nothing without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined)

    expect(() => playChime()).not.toThrow()
    expect(instances).toHaveLength(0)
  })

  it('swallows audio errors', () => {
    vi.spyOn(FakeAudioContext.prototype, 'createOscillator').mockImplementation(
      () => {
        throw new Error('audio failed')
      }
    )

    expect(() => playChime()).not.toThrow()
  })
})
