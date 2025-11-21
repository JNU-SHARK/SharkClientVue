/**
 * Web Worker for heavy background tasks, written in TypeScript.
 */

addEventListener('message', (e: MessageEvent) => {
  const { task, payload } = e.data

  if (task === 'calculatePrimes') {
    console.log('[Worker] Received task: calculatePrimes up to', payload)
    const startTime = performance.now()
    const result = findPrimes(payload)
    const endTime = performance.now()
    console.log('[Worker] Calculation finished in', (endTime - startTime).toFixed(2), 'ms')

    // Send result back to the main thread
    postMessage({
      task: 'calculationComplete',
      result: `Found ${result.length} primes up to ${payload}.`,
      duration: (endTime - startTime).toFixed(2)
    })
  }
})

/**
 * A simple (and inefficient) function to find prime numbers.
 * @param {number} max
 */
function findPrimes(max: number): number[] {
  const primes: number[] = []
  for (let i = 2; i <= max; i++) {
    let isPrime = true
    for (let j = 2; j <= Math.sqrt(i); j++) {
      if (i % j === 0) {
        isPrime = false
        break
      }
    }
    if (isPrime) {
      primes.push(i)
    }
  }
  return primes
}
