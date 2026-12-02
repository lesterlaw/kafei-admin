'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

async function verifyAdmin() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Not authenticated')
  }

  const { data: admin } = await supabase
    .from('admins')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!admin) {
    throw new Error('Admin access required')
  }

  return admin
}

export async function getUsers() {
  try {
    await verifyAdmin()
    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('getUsers:', error.message)
      return []
    }

    return JSON.parse(JSON.stringify(data || []))
  } catch (error) {
    console.error('getUsers:', error)
    return []
  }
}

export async function getUserById(id: string) {
  try {
    await verifyAdmin()
    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) {
      console.error('getUserById:', error.message)
      return null
    }

    return data
  } catch (error) {
    console.error('getUserById:', error)
    return null
  }
}

/** One customer in a user picker (promo code targeting). */
export interface UserPickerOption {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
}

const USER_PICKER_FIELDS = 'id, full_name, email, phone'
const USER_PICKER_LIMIT = 25
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Newest customers matching a name, email, phone or exact user id, for the
 * promo code user picker. An empty search returns the newest customers.
 */
export async function searchUsersForPicker(
  query: string
): Promise<UserPickerOption[]> {
  try {
    await verifyAdmin()
    const supabase = createAdminClient()
    // Characters that would break PostgREST's or() filter are dropped
    const term = String(query || '')
      .replace(/[,()*%\\:"]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)

    let request = supabase
      .from('users')
      .select(USER_PICKER_FIELDS)
      .order('created_at', { ascending: false })
      .limit(USER_PICKER_LIMIT)

    if (UUID_PATTERN.test(term)) {
      request = request.eq('id', term)
    } else if (term) {
      // Phones are stored without spaces, so "9123 4567" still finds them
      const phoneTerm = term.replace(/[\s-]/g, '')
      request = request.or(
        [
          `full_name.ilike."%${term}%"`,
          `email.ilike."%${term}%"`,
          `phone.ilike."%${phoneTerm}%"`,
        ].join(',')
      )
    }

    const { data, error } = await request
    if (error) {
      console.error('searchUsersForPicker:', error.message)
      return []
    }
    return (data || []) as UserPickerOption[]
  } catch (error) {
    console.error('searchUsersForPicker:', error)
    return []
  }
}

/** Names and contacts for users already picked (by id). */
export async function getUsersForPicker(
  ids: string[]
): Promise<UserPickerOption[]> {
  const valid = [...new Set(ids)].filter((id) => UUID_PATTERN.test(id))
  if (valid.length === 0) return []
  try {
    await verifyAdmin()
    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('users')
      .select(USER_PICKER_FIELDS)
      .in('id', valid)
    if (error) {
      console.error('getUsersForPicker:', error.message)
      return []
    }
    return (data || []) as UserPickerOption[]
  } catch (error) {
    console.error('getUsersForPicker:', error)
    return []
  }
}

export async function createUser(formData: FormData) {
  await verifyAdmin()
  const supabase = createAdminClient()

  const email = formData.get('email') as string
  const fullName = formData.get('full_name') as string
  const phone = formData.get('phone') as string
  const password = formData.get('password') as string

  // Generate referral code
  const referralCode = Math.random().toString(36).substring(2, 9).toUpperCase()

  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })

  if (authError || !authData.user) {
    return { error: authError?.message || 'Failed to create user' }
  }

  const { error: userError } = await supabase.from('users').insert({
    id: authData.user.id,
    email,
    full_name: fullName,
    phone,
    referral_code: referralCode,
  })

  if (userError) {
    return { error: userError.message }
  }

  revalidatePath('/dashboard/users')
  return { success: true }
}

export async function updateUser(id: string, formData: FormData) {
  await verifyAdmin()
  const supabase = createAdminClient()

  const fullName = formData.get('full_name') as string
  const phone = formData.get('phone') as string
  const email = formData.get('email') as string

  const { error } = await supabase
    .from('users')
    .update({ full_name: fullName, phone, email })
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/users')
  return { success: true }
}

export async function updateUserStatus(id: string, isBlocked: boolean) {
  await verifyAdmin()
  const supabase = createAdminClient()
  const { error } = await supabase
    .from('users')
    .update({ is_blocked: isBlocked })
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/users')
  return { success: true }
}

// Staff order every drink free (lib/product-logic/staff.ts)
export async function updateUserStaff(id: string, isStaff: boolean) {
  await verifyAdmin()
  const supabase = createAdminClient()
  const { error } = await supabase
    .from('users')
    .update({ is_staff: isStaff })
    .eq('id', id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/users')
  revalidatePath(`/dashboard/users/${id}`)
  return { success: true }
}

export async function deleteUser(id: string) {
  await verifyAdmin()
  const supabase = createAdminClient()
  const { error } = await supabase.from('users').delete().eq('id', id)

  if (error) {
    return { error: error.message }
  }

  await supabase.auth.admin.deleteUser(id)
  revalidatePath('/dashboard/users')
  return { success: true }
}
