import { randomUUID } from 'node:crypto'
import {
  authorizeBusinessOwner,
  errorMessage,
  errorStatus,
  getServerConfig,
  razorpayAuthorization,
  sendJson,
  SUBSCRIPTION_PLANS,
} from '../_lib/subscription.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, { error: 'Method not allowed.' })
  }

  try {
    const config = getServerConfig()
    const businessId = req.body?.business_id
    const requestedProductLimit = Number(req.body?.product_limit ?? 50)
    const plan = SUBSCRIPTION_PLANS[requestedProductLimit]
    if (!plan) return sendJson(res, 400, { error: 'Choose a valid subscription plan.' })
    const { user, business, adminClient } = await authorizeBusinessOwner(req, businessId, config)
    const receipt = `ldg_${randomUUID().replaceAll('-', '')}`
    const razorpayResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: razorpayAuthorization(config),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: plan.amountPaise,
        currency: 'INR',
        receipt,
        notes: { business_id: businessId, user_id: user.id },
      }),
    })
    if (!razorpayResponse.ok) {
      console.error('Razorpay order creation failed:', razorpayResponse.status)
      return sendJson(res, 502, { error: 'Razorpay could not create the payment order. Please try again.' })
    }

    const razorpayOrder = await razorpayResponse.json()
    if (
      typeof razorpayOrder.id !== 'string'
      || !/^order_[A-Za-z0-9]+$/.test(razorpayOrder.id)
      || razorpayOrder.amount !== plan.amountPaise
      || razorpayOrder.currency !== 'INR'
    ) {
      console.error('Razorpay returned an unexpected subscription order.')
      return sendJson(res, 502, { error: 'Razorpay returned an invalid payment order. Please try again.' })
    }

    const { error: insertError } = await adminClient
      .from('business_subscription_payments')
      .insert({
        business_id: businessId,
        requested_by: user.id,
        provider_order_id: razorpayOrder.id,
        amount_paise: plan.amountPaise,
      })
    if (insertError) {
      console.error('Unable to save Razorpay subscription order:', insertError.message)
      return sendJson(res, 500, { error: 'Unable to save this payment attempt. Please contact support before retrying.' })
    }

    return sendJson(res, 200, {
      key_id: config.razorpayKeyId,
      order_id: razorpayOrder.id,
      amount: plan.amountPaise,
      currency: 'INR',
      business_name: business.name,
      product_limit: plan.productLimit,
      prefill: { name: user.user_metadata?.full_name || '', email: user.email || '' },
    })
  } catch (error) {
    console.error('Subscription order request failed:', error)
    return sendJson(res, errorStatus(error), { error: errorMessage(error) })
  }
}
