// Shim loaded before the app bundle to provide Buffer and crypto.getRandomValues
;(function () {
  try {
    // If the preload exposed Buffer, use it
    if (typeof window.Buffer === 'undefined' && window.api && window.api.Buffer) {
      window.Buffer = window.api.Buffer
    }

    // Use secureRandom exposed by preload (preload runs before this script)
    if (typeof window.crypto === 'undefined') {
      window.crypto = {}
    }

    if (typeof window.crypto.getRandomValues === 'undefined') {
      if (window.secureRandom && typeof window.secureRandom.getRandomValues === 'function') {
        window.crypto.getRandomValues = function (arr) {
          var bytes = window.secureRandom.getRandomValues(arr.length)
          arr.set(bytes)
          return arr
        }
      }
    }
  } catch (e) {
    // Fail silently; errors here will be logged in the renderer console.
    console.error('secure-random shim failed', e)
  }
})()
