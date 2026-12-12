// Waits live only as long as the requesting chat's call. The room checks and
// subscribes synchronously, so no turn can commit between those operations.
export class PartyWaits {
  pending = new Map()

  wait(caller, captain, waitMs, check, busy) {
    const initial = check()
    if (initial.result) return initial.result
    if (this.pending.has(caller) || this.pending.size >= 64) throw busy()
    return new Promise((resolve, reject) => {
      const settle = () => {
        clearTimeout(timer)
        this.pending.delete(caller)
      }
      const record = {
        captain,
        target: initial.target,
        refresh: (expired) => {
          try {
            const state = check()
            if (!expired && !state.result) {
              record.target = state.target
              return
            }
            settle()
            resolve(state.result ?? { status: 'waiting' })
          } catch (error) {
            settle()
            reject(error)
          }
        }
      }
      const timer = setTimeout(() => record.refresh(true), waitMs)
      this.pending.set(caller, record)
    })
  }

  committed(changed) {
    for (const record of this.pending.values()) {
      if (changed.has(record.captain) || changed.has(record.target)) record.refresh(false)
    }
  }
}
