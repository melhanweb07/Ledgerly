import { createClient } from '@supabase/supabase-js'

export const SUBSCRIPTION_PLANS = {
  50: { amountPaise: 29900, productLimit: 50 },
  70: { amountPaise: 37000, productLimit: 70 },
  130: { amountPaise: 53000, productLimit: 130 },
}

export function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(JSON.stringify(payload))
}

export function getServerConfig() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const razorpayKeyId = process.env.RAZORPAY_KEY_ID
  const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !razorpayKeyId || !razorpayKeySecret) {
    throw new Error('Subscription payments are not configured on the server.')
  }

  return { supabaseUrl, supabaseAnonKey, serviceRoleKey, razorpayKeyId, razorpayKeySecret }
}

export async function authorizeBusinessOwner(req, businessId, config) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId ?? '')) {
    const error = new Error('Invalid business.')
    error.status = 400
    throw error
  }

  const authorization = req.headers.authorization
  const tokenMatch = typeof authorization === 'string' && authorization.match(/^Bearer\s+(.+)$/i)
  if (!tokenMatch) {
    const error = new Error('Sign in to manage your subscription.')
    error.status = 401
    throw error
  }

  const userClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userResult, error: userError } = await userClient.auth.getUser(tokenMatch[1])
  if (userError || !userResult.user) {
    const error = new Error('Your session is invalid. Sign in again.')
    error.status = 401
    throw error
  }

  const adminClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: membership, error: membershipError } = await adminClient
    .from('business_members')
    .select('role,businesses!inner(id,name,status)')
    .eq('business_id', businessId)
    .eq('user_id', userResult.user.id)
    .maybeSingle()

  if (membershipError) throw membershipError
  if (!membership || membership.role !== 'owner') {
    const error = new Error('Only the shop owner can purchase or renew a subscription.')
    error.status = 403
    throw error
  }
  const business = Array.isArray(membership.businesses) ? membership.businesses[0] : membership.businesses
  if (!business || business.id !== businessId || business.status !== 'active') {
    const error = new Error('This business is not active.')
    error.status = 403
    throw error
  }

  return { user: userResult.user, business, adminClient }
}

export function razorpayAuthorization(config) {
  return `Basic ${Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString('base64')}`
}

export function errorStatus(error) {
  return Number.isInteger(error?.status) ? error.status : 500
}

export function errorMessage(error) {
  if (errorStatus(error) === 500) return 'Unable to process the subscription payment right now.'
  return error.message
}
