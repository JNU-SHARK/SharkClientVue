// CRITICAL: This runs before ANY module code (including simple-peer's checks)
// Preload has already exposed window.secureRandom and window.api.Buffer
console.log('[SHIM] Starting crypto shim setup')
console.log('[SHIM] window.secureRandom available?', !!window.secureRandom)
console.log('[SHIM] window.api available?', !!window.api)

var globalObj = typeof globalThis !== 'undefined' ? globalThis : window

if (typeof globalObj.Buffer === 'undefined' && window.api && window.api.Buffer) {
  globalObj.Buffer = window.api.Buffer
  console.log('[SHIM] Buffer set on global object')
}
if (typeof window.Buffer === 'undefined' && globalObj.Buffer) {
  window.Buffer = globalObj.Buffer
  console.log('[SHIM] window.Buffer aliased to global Buffer')
}

if (typeof globalObj.crypto === 'undefined') {
  globalObj.crypto = {}
  console.log('[SHIM] Created globalObj.crypto object')
}
if (typeof window.crypto === 'undefined') {
  window.crypto = globalObj.crypto
  console.log('[SHIM] window.crypto aliased to globalObj.crypto')
}
if (!globalObj.crypto.getRandomValues && window.secureRandom) {
  globalObj.crypto.getRandomValues = function (arr) {
    console.log('[SHIM] getRandomValues called with array length:', arr.length)
    var bytes = window.secureRandom.getRandomValues(arr.length)
    arr.set(bytes)
    return arr
  }
  console.log('[SHIM] Set globalObj.crypto.getRandomValues')
}
if (!window.crypto.getRandomValues && globalObj.crypto.getRandomValues) {
  window.crypto.getRandomValues = globalObj.crypto.getRandomValues
  console.log('[SHIM] window.crypto.getRandomValues aliased to global object')
}

console.log(
  '[SHIM] Final check - global.crypto.getRandomValues available?',
  !!globalObj.crypto.getRandomValues
)
