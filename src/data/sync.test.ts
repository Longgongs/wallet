import { describe, expect, test, vi } from 'vitest'
import { FEBRUARY, JANUARY, sampleBudget } from '../sample/budget.ts'
import { SaveError, createSync } from './sync.ts'
import type { Backend, Loaded } from './sync.ts'

const loaded = (): Loaded => ({ budget: sampleBudget(), monthIds: new Map([[JANUARY, 'jan']]), memberId: 'A' })
const toggle = (id: string) => ({ type: 'toggleSettled' as const, id })
const settle = () => new Promise((resolve) => setTimeout(resolve))

async function started(backend: Partial<Backend>) {
  const full: Backend = { load: async () => loaded(), save: async () => {}, createMonth: async () => {}, addEmptyMonth: async () => {}, ...backend }
  const sync = createSync(full)
  await sync.refresh()
  const isSettled = (id: string) => sync.getState().data!.budget.entries.find((e) => e.id === id)!.isSettled
  return { sync, isSettled }
}

describe('sync', () => {
  test('shows a change at once and saves it', async () => {
    const save = vi.fn(async () => {})
    const { sync, isSettled } = await started({ save })
    sync.change(toggle('a-food'))

    expect(isSettled('a-food')).toBe(true)
    expect(sync.getState().saving).toBe('saving')
    await settle()
    expect(save).toHaveBeenCalledWith({ entries: { update: [{ id: 'a-food', is_settled: true }] } })
    expect(sync.getState().saving).toBe('idle')
  })

  test('saves changes one at a time, in order', async () => {
    const order: string[] = []
    const save = vi.fn(async (changes) => {
      order.push(`start ${changes.entries.update[0].id}`)
      await settle()
      order.push('end')
    })
    const { sync } = await started({ save })
    sync.change(toggle('a-food'))
    sync.change(toggle('a-house'))
    await settle()
    await settle()
    await settle()

    expect(order).toEqual(['start a-food', 'end', 'start a-house', 'end'])
  })

  test('without a connection it keeps the changes and saves them on retry', async () => {
    let online = false
    const save = vi.fn(async () => {
      if (!online) throw new SaveError('offline', true)
    })
    const { sync, isSettled } = await started({ save })
    sync.change(toggle('a-food'))
    await settle()
    sync.change(toggle('a-house'))
    await settle()

    expect(sync.getState().saving).toBe('waiting')
    expect(isSettled('a-food')).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)

    online = true
    sync.retry()
    await settle()
    await settle()
    expect(sync.getState().saving).toBe('idle')
    expect(save).toHaveBeenCalledTimes(3)
  })

  test('when the database refuses, it goes back to what is stored and says so', async () => {
    const { sync, isSettled } = await started({
      save: async () => {
        throw new SaveError('refused', false)
      },
    })
    sync.change(toggle('a-food'))
    sync.change(toggle('a-house'))
    await settle()
    await settle()

    expect(isSettled('a-food')).toBe(false)
    expect(isSettled('a-house')).toBe(false)
    expect(sync.getState()).toMatchObject({ saving: 'idle', error: 'refused' })
    sync.dismissError()
    expect(sync.getState().error).toBeNull()
  })

  test('a reload that started before a change does not hide the change', async () => {
    let finish: (data: Loaded) => void = () => {}
    let calls = 0
    const { sync, isSettled } = await started({
      load: () => (++calls === 1 ? Promise.resolve(loaded()) : new Promise((resolve) => { finish = resolve })),
    })
    const reload = sync.refresh()
    sync.change(toggle('a-food'))
    finish(loaded())
    await reload

    expect(isSettled('a-food')).toBe(true)
  })

  test('creates a month and shows it', async () => {
    let created = false
    const createMonth = vi.fn(async () => {
      created = true
    })
    const load = async () => {
      const data = loaded()
      return created ? { ...data, budget: { ...data.budget, months: [JANUARY, FEBRUARY] } } : data
    }
    const { sync } = await started({ load, createMonth })

    expect(await sync.createMonth(FEBRUARY)).toBeNull()
    expect(createMonth).toHaveBeenCalledWith(FEBRUARY)
    expect(sync.getState().data!.budget.months).toEqual([JANUARY, FEBRUARY])
  })

  test('adds a past month without asking for the next one', async () => {
    const createMonth = vi.fn(async () => {})
    const months = [JANUARY]
    const addEmptyMonth = async (month: string) => {
      months.unshift(month)
    }
    const load = async () => ({ ...loaded(), budget: { ...sampleBudget(), months: [...months] } })
    const { sync } = await started({ load, createMonth, addEmptyMonth })

    expect(await sync.addPastMonth('2026-12-01')).toBeNull()
    expect(sync.getState().data!.budget.months).toEqual(['2026-12-01', JANUARY])
    expect(createMonth).not.toHaveBeenCalled()
  })

  test('does not create a month while changes are unsaved, or when the database refuses', async () => {
    const createMonth = vi.fn(async () => {
      throw new SaveError('refused', false)
    })
    const save = async () => {
      throw new SaveError('offline', true)
    }
    const { sync } = await started({ save, createMonth })
    expect(await sync.createMonth(FEBRUARY)).toBe('refused')

    sync.change(toggle('a-food'))
    await settle()
    expect(await sync.createMonth(FEBRUARY)).toMatch('ยังบันทึกไม่เสร็จ')
    expect(createMonth).toHaveBeenCalledTimes(1)
  })

  test('reports a first load that failed, and keeps the data when a later one fails', async () => {
    let fails = true
    const load = async () => {
      if (fails) throw new Error('no connection')
      return loaded()
    }
    const { sync } = await started({ load })
    expect(sync.getState()).toMatchObject({ data: null, loadFailed: true })

    fails = false
    await sync.refresh()
    expect(sync.getState().loadFailed).toBe(false)
    fails = true
    await sync.refresh()
    expect(sync.getState().data).not.toBeNull()
  })
})
