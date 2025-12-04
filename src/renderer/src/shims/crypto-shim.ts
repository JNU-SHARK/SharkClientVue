/*
 * Crypto/Buffer shim that must execute before any renderer code runs.
 * It bridges preload-exposed helpers (window.secureRandom, window.api.Buffer)
 * to the browser globals so libraries like simple-peer behave correctly.
 */

type SecureRandomShim = {
  getRandomValues: (size: number) => Uint8Array
}

type ExtendedWindow = Window &
  typeof globalThis & {
    secureRandom?: SecureRandomShim
    Buffer?: typeof Buffer
    BufferPolyfill?: typeof Buffer
  }

type MutableGlobal = typeof globalThis & {
  Buffer?: typeof Buffer
  crypto: Crypto
}

const extendedWindow = window as ExtendedWindow
const globalObj = (typeof globalThis !== 'undefined' ? globalThis : window) as MutableGlobal

console.log('[SHIM] Starting crypto shim setup')
console.log('[SHIM] window.secureRandom available?', !!extendedWindow.secureRandom)
console.log('[SHIM] window.api available?', !!extendedWindow.api)

const bridgeBuffer = (): void => {
  const polyfillBuffer = extendedWindow.BufferPolyfill
  if (!globalObj.Buffer && polyfillBuffer) {
    globalObj.Buffer = polyfillBuffer
    console.log('[SHIM] Buffer set on global object from BufferPolyfill')
  }
  if (!extendedWindow.Buffer && globalObj.Buffer) {
    extendedWindow.Buffer = globalObj.Buffer
    console.log('[SHIM] window.Buffer aliased to global Buffer')
  }
}

const bridgeCrypto = (): void => {
  if (!globalObj.crypto) {
    globalObj.crypto = globalObj.crypto ?? ({} as Crypto)
    console.log('[SHIM] Created globalObj.crypto object')
  }
  if (!extendedWindow.crypto) {
    extendedWindow.crypto = globalObj.crypto
    console.log('[SHIM] window.crypto aliased to globalObj.crypto')
  }

  if (!globalObj.crypto.getRandomValues && extendedWindow.secureRandom) {
    const shim = ((array: Uint8Array) => {
      console.log('[SHIM] getRandomValues called with array length:', array.length)
      const bytes =
        extendedWindow.secureRandom?.getRandomValues(array.length) ?? new Uint8Array(array.length)
      array.set(bytes)
      return array
    }) as Crypto['getRandomValues']

    globalObj.crypto.getRandomValues = shim
    console.log('[SHIM] Set globalObj.crypto.getRandomValues')
  }

  if (!extendedWindow.crypto.getRandomValues && globalObj.crypto.getRandomValues) {
    extendedWindow.crypto.getRandomValues = globalObj.crypto.getRandomValues
    console.log('[SHIM] window.crypto.getRandomValues aliased to global object')
  }
}

const runShim = (): void => {
  bridgeBuffer()
  bridgeCrypto()
  console.log(
    '[SHIM] Final check - global.crypto.getRandomValues available?',
    !!globalObj.crypto.getRandomValues
  )
}

runShim()
