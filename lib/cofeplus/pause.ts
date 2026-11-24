import type { SupabaseClient } from '@supabase/supabase-js'
import type { CofeplusEnvironment } from '@/lib/cofeplus/config'
import { fetchPodAvailability } from '@/lib/cofeplus/dispatch'
import { getMaintenanceState } from '@/lib/maintenance'

/**
 * The live queue pauses while the machine reports a fault or admin has turned
 * on maintenance mode (SLP-1739). Nothing new is activated, open QR timers
 * stop counting down, and everything carries on once both are clear.
 */
export type QueuePause =
  | { paused: false }
  | {
      paused: true
      reason: 'maintenance' | 'machine'
      status: string
      /** For a customer still waiting in the queue */
      queuedMessage: string
      /** For a customer holding a QR code */
      scanMessage: string
      /** Kiosk screen title when someone scans during the pause */
      kioskMessage: string
    }

const HEALTH_CACHE_MS = 5_000
const healthCache = new Map<
  string,
  { at: number; value: { available: boolean; status: string } }
>()

async function podHealth(podId: string, environment: CofeplusEnvironment) {
  const key = `${environment}:${podId}`
  const hit = healthCache.get(key)
  if (hit && Date.now() - hit.at < HEALTH_CACHE_MS) return hit.value
  const value = await fetchPodAvailability(podId, environment)
  healthCache.set(key, { at: Date.now(), value })
  return value
}

export const MACHINE_PAUSED_QUEUED_MESSAGE =
  'The machine is paused right now. You keep your place in the queue, and it moves again as soon as the machine is back.'
export const MACHINE_PAUSED_SCAN_MESSAGE =
  'The machine is paused right now. Your QR code stays valid, and the timer restarts when the machine is back.'

export async function getQueuePause(
  adminClient: SupabaseClient,
  podId: string | null | undefined,
  environment: CofeplusEnvironment
): Promise<QueuePause> {
  const maintenance = await getMaintenanceState(adminClient)
  if (maintenance.enabled) {
    return {
      paused: true,
      reason: 'maintenance',
      status: 'maintenance',
      queuedMessage: `${maintenance.message} You keep your place in the queue.`,
      scanMessage: `${maintenance.message} Your QR code stays valid, and the timer restarts when we're back.`,
      kioskMessage: "Under maintenance. Your QR code stays valid: scan it again when we're back.",
    }
  }

  if (!podId) return { paused: false }
  const health = await podHealth(podId, environment)
  if (health.available) return { paused: false }

  return {
    paused: true,
    reason: 'machine',
    status: health.status,
    queuedMessage: MACHINE_PAUSED_QUEUED_MESSAGE,
    scanMessage: MACHINE_PAUSED_SCAN_MESSAGE,
    kioskMessage: "Machine paused. Your QR code stays valid: scan it again when it's back.",
  }
}
