// Keeps the budget on the screen and the one in the database together. A change
// shows at once and is saved in the background, one at a time and in order.
import type { Budget, MonthKey } from '../domain/types.ts'
import { applyChange } from './change.ts'
import type { Change } from './change.ts'
import { changesBetween } from './rows.ts'
import type { Changes } from './rows.ts'

export interface Loaded {
  budget: Budget
  monthIds: Map<MonthKey, string>
  /** The member who is signed in. Null when the user is not a member. */
  memberId: string | null
}

export interface Backend {
  load: () => Promise<Loaded>
  /** Throws a SaveError. */
  save: (changes: Changes) => Promise<void>
  /** Does nothing when the month exists. Throws a SaveError. */
  createMonth: (month: MonthKey) => Promise<void>
  /** Adds the month without any items. Does nothing when it exists. Throws a SaveError. */
  addEmptyMonth: (month: MonthKey) => Promise<void>
}

export class SaveError extends Error {
  /** The connection failed, so the same changes may well be saved later. */
  readonly canRetry: boolean

  constructor(message: string, canRetry: boolean) {
    super(message)
    this.canRetry = canRetry
  }
}

export interface SyncState {
  /** Null until the first load has finished. */
  data: Loaded | null
  loadFailed: boolean
  /** "waiting": the connection failed and unsaved changes are kept. */
  saving: 'idle' | 'saving' | 'waiting'
  /** Why the last change was refused and taken back. */
  error: string | null
}

export type Sync = ReturnType<typeof createSync>

export function createSync(backend: Backend) {
  let state: SyncState = { data: null, loadFailed: false, saving: 'idle', error: null }
  const listeners = new Set<() => void>()
  /** Unsaved changes, each with the budget it leads to. */
  let queue: { changes: Changes; after: Budget }[] = []
  /** What the database holds, as far as we know. */
  let stored: Loaded | null = null
  let version = 0

  function set(next: Partial<SyncState>) {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  async function refresh() {
    if (queue.length > 0) return
    const startedAt = version
    try {
      const data = await backend.load()
      // Something changed meanwhile, so this copy may be missing it.
      if (version !== startedAt) return
      stored = data
      set({ data, loadFailed: false })
    } catch {
      set({ loadFailed: true })
    }
  }

  async function saveQueue() {
    set({ saving: 'saving' })
    while (queue.length > 0) {
      const { changes, after } = queue[0]
      try {
        await backend.save(changes)
        if (stored) stored = { ...stored, budget: after }
        queue = queue.slice(1)
      } catch (error) {
        if (error instanceof SaveError && error.canRetry) return set({ saving: 'waiting' })
        // Later changes may build on the refused one, so they go too.
        queue = []
        version++
        set({ data: stored, saving: 'idle', error: error instanceof Error ? error.message : String(error) })
        await refresh()
        return
      }
    }
    set({ saving: 'idle' })
  }

  async function createWith(create: Backend['createMonth'], month: MonthKey): Promise<string | null> {
    if (queue.length > 0) return 'รายการก่อนหน้ายังบันทึกไม่เสร็จ รอสักครู่แล้วลองใหม่'
    try {
      await create(month)
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
    // A load that is still under way may have started before the month existed.
    version++
    await refresh()
    return state.data?.budget.months.includes(month) ? null : 'สร้างเดือนแล้ว แต่โหลดข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง'
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Fetches what the other person changed. Does nothing while changes are unsaved. */
    refresh,
    change(change: Change) {
      if (!state.data) return
      const { budget, monthIds } = state.data
      const after = applyChange(budget, change)
      const changes = changesBetween(budget, after, monthIds)
      if (Object.keys(changes).length === 0) return

      version++
      queue = [...queue, { changes, after }]
      set({ data: { ...state.data, budget: after }, error: null })
      if (state.saving === 'idle') void saveQueue()
    },
    /** Returns why it failed, or null when the month exists now. */
    createMonth: (month: MonthKey) => createWith(backend.createMonth, month),
    /** Same, for an empty month before the latest one. */
    addPastMonth: (month: MonthKey) => createWith(backend.addEmptyMonth, month),
    retry() {
      if (state.saving === 'waiting') void saveQueue()
    },
    dismissError: () => set({ error: null }),
  }
}
