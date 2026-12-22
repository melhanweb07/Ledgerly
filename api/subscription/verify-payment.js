import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  authorizeBusinessOwner,
  errorMessage,
  errorStatus,
  getServerConfig,
  razorpayAuthorization,
  sendJson,
} from '../_lib/subscription.js'

function isValidRazorpaySignature(orderId, paymentId, signature, secret) {
  const expected = createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
  const expectedBuffer = Buffer.from(expected, 'hex')
  const actualBuffer = Buffer.from(signature, 'hex')
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer)
}

async function getRazorpayPayment(paymentId, config) {
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: razorpayAuthorization(config) },
  })
  if (!response.ok) {
    console.error('Razorpay payment lookup failed:', response.status)
    throw new Error('Unable to verify payment status with Razorpay.')
  }
  return response.json()
}

async function captureAuthorizedPayment(paymentId, amountPaise, config) {
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: razorpayAuthorization(config),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR' }),
  })
  if (!response.ok) {
    console.error('Razorpay payment capture failed:', response.status)
    throw new Error('Payment was authorized but could not be captured. Please contact support before retrying.')
  }
  return response.json()
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, { error: 'Method not allowed.' })
  }

  try {
    const config = getServerConfig()
    const {
      business_id: businessId,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body ?? {}
    if (
      typeof orderId !== 'string' || !/^order_[A-Za-z0-9]+$/.test(orderId)
      || typeof paymentId !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(paymentId)
      || typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)
    ) {
      return sendJson(res, 400, { error: 'Invalid Razorpay payment response.' })
    }

    const { user, adminClient } = await authorizeBusinessOwner(req, businessId, config)
    const { data: subscriptionOrder, error: orderError } = await adminClient
      .from('business_subscription_payments')
      .select('provider_order_id,provider_payment_id,amount_paise,status,expires_at')
      .eq('business_id', businessId)
      .eq('requested_by', user.id)
      .eq('provider_order_id', orderId)
      .maybeSingle()
    if (orderError) throw orderError
    if (!subscriptionOrder || !Number.isInteger(subscriptionOrder.amount_paise) || subscriptionOrder.amount_paise < 100) {
      return sendJson(res, 404, { error: 'Subscription payment order not found.' })
    }
    if (!isValidRazorpaySignature(orderId, paymentId, signature, config.razorpayKeySecret)) {
      return sendJson(res, 400, { error: 'Razorpay payment signature could not be verified.' })
    }
    if (subscriptionOrder.status === 'paid' && subscriptionOrder.provider_payment_id === paymentId) {
      return sendJson(res, 200, { success: true, expires_at: subscriptionOrder.expires_at })
    }
    if (subscriptionOrder.status !== 'pending') {
      return sendJson(res, 409, { error: 'This subscription payment order has already been processed.' })
    }

    let payment = await getRazorpayPayment(paymentId, config)
    if (payment.order_id !== orderId || payment.amount !== subscriptionOrder.amount_paise || payment.currency !== 'INR') {
      return sendJson(res, 400, { error: 'Razorpay payment details do not match this subscription order.' })
    }
    if (payment.status === 'authorized') {
      payment = await captureAuthorizedPayment(paymentId, subscriptionOrder.amount_paise, config)
    }
    if (payment.status !== 'captured' || payment.captured !== true) {
      return sendJson(res, 409, { error: 'Razorpay has not confirmed the captured payment yet. Please try verification again shortly.' })
    }

    const { data: expiry, error: activationError } = await adminClient.rpc('activate_business_subscription', {
      target_business_id: businessId,
      target_provider_order_id: orderId,
      target_provider_payment_id: paymentId,
    })
    if (activationError) throw activationError
    return sendJson(res, 200, { success: true, expires_at: expiry })
  } catch (error) {
    console.error('Subscription payment verification failed:', error)
    return sendJson(res, errorStatus(error), { error: errorMessage(error) })
  }
}
