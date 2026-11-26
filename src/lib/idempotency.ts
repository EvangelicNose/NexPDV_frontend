import { useMemo, useRef } from 'react'

/**
 * One Idempotency-Key per user intent.
 *
 * The backend replays a successful response for a repeated key, forgets the key when the request
 * fails, and rejects a key reused with a different payload (409 IDEMPOTENCY_KEY_CONFLICT). So:
 * - retrying the same payload (e.g. after a timeout) must reuse the key, or the operation may run twice;
 * - changing the payload needs a new key;
 * - after success the key is discarded, so a deliberate repeat (another identical withdrawal) is new.
 *
 * `keyFor(payload)` returns the current key while the payload is unchanged and a new one otherwise.
 * Include everything that identifies the operation (target ids and body) in the payload.
 */
export function useIdempotencyKey() {
  const current = useRef<{ fingerprint: string; key: string } | null>(null)
  return useMemo(
    () => ({
      keyFor(payload: unknown) {
        const fingerprint = JSON.stringify(payload)
        if (current.current?.fingerprint !== fingerprint)
          current.current = { fingerprint, key: crypto.randomUUID() }
        return current.current.key
      },
      reset() {
        current.current = null
      },
    }),
    [],
  )
}
