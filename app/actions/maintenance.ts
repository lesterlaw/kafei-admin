'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  getMaintenanceState,
  setMaintenanceState,
  type MaintenanceState,
} from '@/lib/maintenance'

async function verifyAdmin() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: admin } = await supabase
    .from('admins')
    .select('id')
    .eq('id', user.id)
    .single()
  if (!admin) throw new Error('Admin access required')
}

export type MaintenanceStatus = MaintenanceState & { defaultMessage: string }

export async function getMaintenanceStatus(): Promise<MaintenanceStatus> {
  await verifyAdmin()
  const state = await getMaintenanceState(createAdminClient(), { fresh: true })
  return { ...state, defaultMessage: DEFAULT_MAINTENANCE_MESSAGE }
}

export async function saveMaintenanceMode(input: { enabled: boolean; message: string }) {
  await verifyAdmin()
  try {
    const state = await setMaintenanceState(
      { enabled: input.enabled, message: input.message },
      createAdminClient()
    )
    revalidatePath('/dashboard/settings')
    return { success: true as const, state }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to save maintenance mode',
    }
  }
}
