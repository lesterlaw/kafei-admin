import { NextRequest } from 'next/server'
import { createApiResponse, createApiError } from '@/lib/api/middleware'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Public drink menu for guests browsing the app before they sign in (SLP-1913).
 * View only: just what the menu card shows, nothing the machine or checkout uses.
 */
export async function GET(_request: NextRequest) {
  try {
    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('products')
      .select('id, name, description, price, temperature, image_url')
      .eq('is_hidden', false)
      .order('created_at', { ascending: false })

    if (error) {
      return createApiError(error.message, 500)
    }

    return createApiResponse(data || [])
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal server error'
    return createApiError(message, 500)
  }
}
