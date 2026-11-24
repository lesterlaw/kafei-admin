import { NextRequest, NextResponse } from 'next/server'
import { createApiResponse, createApiError, authenticateRequest } from '@/lib/api/middleware'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { publicKioskColumns } from '@/lib/kiosk/device'
import { getMaintenanceState } from '@/lib/maintenance'

export async function GET(request: NextRequest) {
  try {
    const user = await authenticateRequest(request)
    if (!user) {
      return createApiError('Unauthorized', 401)
    }

    const supabase = await createServerSupabaseClient()
    const { data, error } = await supabase
      .from('kiosks')
      .select(publicKioskColumns())
      .eq('is_active', true)
      .order('name', { ascending: true })

    if (error) {
      return createApiError(error.message, 500)
    }

    // In maintenance the app drops the "Open" badge (it shows one only for is_active)
    const maintenance = await getMaintenanceState()
    const kiosks = (data || []) as unknown as Record<string, unknown>[]
    return createApiResponse(
      maintenance.enabled
        ? kiosks.map((kiosk) => ({ ...kiosk, is_active: false, maintenance_message: maintenance.message }))
        : kiosks
    )
  } catch (error: any) {
    return createApiError(error.message || 'Internal server error', 500)
  }
}




