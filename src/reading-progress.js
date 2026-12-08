export function createReadingProgress (bookUrl, callbacks) {
  const key = `lastReadPosition_${bookUrl}`
  let pending = null
  let saving = false
  let saved = null

  async function flush () {
    saving = true
    while (pending) {
      const cfi = pending
      pending = null
      if (cfi === saved) continue
      try {
        if (callbacks) await callbacks.save(cfi)
        else localStorage.setItem(key, cfi)
        saved = cfi
      } catch (error) {
        console.warn('Candle Reader progress could not be saved:', error)
      }
    }
    saving = false
  }

  return {
    async load () {
      try {
        const cfi = callbacks ? await callbacks.load() : localStorage.getItem(key)
        saved = typeof cfi === 'string' && cfi.startsWith('epubcfi(') ? cfi : null
        return saved
      } catch (error) {
        console.warn('Candle Reader progress could not be loaded:', error)
        return null
      }
    },
    save (cfi) {
      if (!cfi) return
      pending = cfi
      if (!saving) void flush()
    },
  }
}
