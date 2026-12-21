/** Deterministic 32-bit generator. The same seed yields the same sequence. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A non-zero seed for runs that asked the clock to choose one. */
export function freshSeed() {
  const cryptoObj = globalThis.crypto
  if (cryptoObj?.getRandomValues) {
    const buf = new Uint32Array(1)
    cryptoObj.getRandomValues(buf)
    const value = buf[0]! & 0x7fffffff
    return value === 0 ? 1 : value
  }
  const value = Math.floor(Math.random() * 0x7fffffff)
  return value === 0 ? 1 : value
}
