import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Admin maintenance mode (SLP-1738). While it is on, the server refuses new
 * orders, payments and plan purchases with the message below, kiosks hold
 * scans, and the machine queue pauses (SLP-1739). Stored in app_settings so
 * it works with the app already in the stores: the app shows these error
 * messages as they come.
 */
export const MAINTENANCE_SETTING_KEY = 'maintenance_mode'
export const MAINTENANCE_MESSAGE_SETTING_KEY = 'maintenance_message'

export const DEFAULT_MAINTENANCE_MESSAGE =
  'KAFEI is under maintenance right now. Please try again a little later.'

export type MaintenanceState = {
  enabled: boolean
  message: string
  updatedAt: string | null
}

/** Short per-instance cache so busy polling does not read the setting every time. */
const CACHE_MS = 5_000
let cached: { at: number; state: MaintenanceState } | null = null

export async function getMaintenanceState(
  adminClient?: SupabaseClient,
  { fresh = false }: { fresh?: boolean } = {}
): Promise<MaintenanceState> {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.state

  const client = adminClient ?? createAdminClient()
  const { data, error } = await client
    .from('app_settings')
    .select('key, value, updated_at')
    .in('key', [MAINTENANCE_SETTING_KEY, MAINTENANCE_MESSAGE_SETTING_KEY])

  if (error) {
    // Never lock customers out because the setting could not be read
    console.warn('[maintenance] read failed', error.message)
    return { enabled: false, message: DEFAULT_MAINTENANCE_MESSAGE, updatedAt: null }
  }

  const byKey = new Map((data || []).map((row) => [row.key as string, row]))
  const flag = byKey.get(MAINTENANCE_SETTING_KEY)
  const customMessage =
    typeof byKey.get(MAINTENANCE_MESSAGE_SETTING_KEY)?.value === 'string'
      ? String(byKey.get(MAINTENANCE_MESSAGE_SETTING_KEY)?.value).trim()
      : ''

  const state: MaintenanceState = {
    enabled: flag?.value === 'on',
    message: customMessage || DEFAULT_MAINTENANCE_MESSAGE,
    updatedAt: (flag?.updated_at as string | undefined) ?? null,
  }
  cached = { at: Date.now(), state }
  return state
}

export async function setMaintenanceState(
  input: { enabled: boolean; message?: string },
  adminClient?: SupabaseClient
): Promise<MaintenanceState> {
  const client = adminClient ?? createAdminClient()
  const now = new Date().toISOString()
  const message = (input.message ?? '').trim().slice(0, 300)
  // Keep the switch time when only the message changes, so the order grace window holds
  const previous = await getMaintenanceState(client, { fresh: true })
  const switchedAt =
    previous.enabled === input.enabled && previous.updatedAt ? previous.updatedAt : now

  const { error } = await client.from('app_settings').upsert(
    [
      {
        key: MAINTENANCE_SETTING_KEY,
        value: input.enabled ? 'on' : 'off',
        updated_at: switchedAt,
      },
      { key: MAINTENANCE_MESSAGE_SETTING_KEY, value: message, updated_at: now },
    ],
    { onConflict: 'key' }
  )
  if (error) {
    throw new Error(`Failed to save maintenance mode: ${error.message}`)
  }

  cached = null
  return getMaintenanceState(client, { fresh: true })
}

/**
 * Order creation runs after the card is charged, and the order request does not
 * carry the payment, so a checkout paid just before maintenance started must
 * still get its order (it then waits in the paused queue). Payments themselves
 * are refused straight away.
 */
export const ORDER_GRACE_MS = 10 * 60 * 1000

/** The message to refuse a customer action with, or null when the app is open. */
export async function maintenanceBlockMessage(
  adminClient?: SupabaseClient,
  { graceMs = 0 }: { graceMs?: number } = {}
): Promise<string | null> {
  const state = await getMaintenanceState(adminClient)
  if (!state.enabled) return null
  if (graceMs > 0 && state.updatedAt) {
    const since = Date.now() - new Date(state.updatedAt).getTime()
    if (since < graceMs) return null
  }
  return state.message
}
