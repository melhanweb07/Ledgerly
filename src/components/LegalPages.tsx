import { ArrowLeft, ShieldCheck, Store } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

export const LEGAL_TERMS_VERSION = '2026-12-22'
export const LEGAL_PRIVACY_VERSION = '2026-12-20'

const operator = 'Mohamed Melhan K O'
const supportEmail = 'minahtech26@gmail.com'
const supportWhatsApp = '+91 96001 59063'
const privacyLastUpdated = 'December 20, 2026'
const subscriptionLastUpdated = 'December 22, 2026'

type LegalPageKind = 'privacy-policy' | 'terms' | 'subscription-plan'

export function isLegalPagePath(pathname: string) {
  return ['/privacy-policy', '/terms', '/subscription-plan'].includes(pathname)
}

export default function LegalPages() {
  const { pathname } = useLocation()
  const page = pathname.slice(1) as LegalPageKind

  return (
    <main className="legal-page">
      <header className="legal-header">
        <Link className="brand" to="/login"><span className="brand-mark"><Store size={19} /></span> NammaDukaan</Link>
        <Link className="legal-back" to="/signup"><ArrowLeft size={15} /> Back to sign up</Link>
      </header>
      <article className="legal-content">
        <p className="eyebrow muted"><ShieldCheck size={14} /> NAMMADUKAAN LEGAL</p>
        {page === 'privacy-policy' && <PrivacyPolicy />}
        {page === 'terms' && <Terms />}
        {page === 'subscription-plan' && <SubscriptionPlan />}
      </article>
      <footer className="legal-footer">
        <span>© 2026 NammaDukaan · Operated by {operator}</span>
        <nav aria-label="Legal pages">
          <Link to="/privacy-policy">Privacy Policy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/subscription-plan">Subscription plan</Link>
        </nav>
      </footer>
    </main>
  )
}

function PrivacyPolicy() {
  return <>
    <p className="eyebrow muted">LAST UPDATED {privacyLastUpdated.toUpperCase()}</p>
    <h1>Privacy Policy</h1>
    <p>This policy explains how {operator} (“NammaDukaan”, “we”, “us”) handles information when you use the NammaDukaan billing and shop-management service.</p>

    <h2>Information we handle</h2>
    <ul>
      <li><strong>Account information:</strong> your name, email address, and account details. Supabase Authentication handles your password; NammaDukaan does not receive or store your plaintext password.</li>
      <li><strong>Business information:</strong> shop name and type, products, prices, inventory, invoices, transactions, staff access, and settings you add.</li>
      <li><strong>Customer information:</strong> details such as customer names, phone numbers, and email addresses that a shop enters into its workspace.</li>
      <li><strong>Subscription information:</strong> plan status, amount, dates, and Razorpay order/payment references needed to verify and manage a subscription. Razorpay handles payment credentials in its checkout.</li>
      <li><strong>Service records:</strong> information in technical and security logs generated while the service operates.</li>
    </ul>

    <h2>How information is used</h2>
    <p>We use this information to provide and secure NammaDukaan, authenticate users, create and manage business workspaces, support billing and invoices, verify subscription payments, respond to support requests, and meet legal obligations.</p>

    <h2>Service providers and sharing</h2>
    <p>NammaDukaan uses Supabase for authentication and database services, Vercel for hosting and serverless functions, and Razorpay to collect and verify NammaDukaan subscription payments. These providers process information needed to deliver their services under their own terms and privacy policies. We do not sell personal information. A shop’s authorized owners and staff can access information within that shop’s workspace. We may also disclose information when legally required or to protect the service and its users.</p>

    <h2>Storage, security, and retention</h2>
    <p>We use access controls and service-provider security features to protect information, but no online service can guarantee absolute security. We retain account and business information while needed to provide the service and for legitimate operational, security, dispute-resolution, or legal purposes. You may request access, correction, or deletion by contacting us; some records may need to be retained where the law requires it.</p>

    <h2>Your responsibilities as a shop</h2>
    <p>Shop owners are responsible for having a lawful basis to enter and use their customers’ information, providing any notices required for their own business, limiting staff access, and responding to requests about data held in their shop workspace.</p>

    <h2>Changes and contact</h2>
    <p>We may update this policy and will revise the “Last updated” date when we do. For privacy requests or questions, contact {operator} at <a href={`mailto:${supportEmail}`}>{supportEmail}</a> or WhatsApp <a href={`https://wa.me/${supportWhatsApp.replace(/\D/g, '')}`}>{supportWhatsApp}</a>.</p>
    <p className="legal-contact">Contact location: Ranipet, Tamil Nadu, India.</p>
  </>
}

function Terms() {
  return <>
    <p className="eyebrow muted">LAST UPDATED {subscriptionLastUpdated.toUpperCase()}</p>
    <h1>Terms and Conditions</h1>
    <p>These terms apply to your use of NammaDukaan, operated by {operator}. By creating an account and selecting the required consent checkbox, you agree to these Terms and acknowledge the <Link to="/privacy-policy">Privacy Policy</Link>.</p>

    <h2>Accounts and workspaces</h2>
    <p>Provide accurate account and shop information, keep your sign-in details secure, and ensure that people using your workspace are authorized. Shop owners are responsible for staff permissions, the accuracy of their records, and complying with laws that apply to their business, invoices, taxes, and customer data.</p>

    <h2>Subscription plan and payment</h2>
    <p>Subscriptions are manually renewed with no automatic recurring charge. The ₹299 plan supports up to 50 products, the ₹370 plan supports up to 70 products, and the ₹530 enterprise plan supports up to 130 products. Each plan provides 30 days of billing access. Access starts after payment verification. A successful renewal or upgrade adds 30 days to the shop’s access period, and the expiry date is shown in your account.</p>
    <p>NammaDukaan, operated by {operator}, may change subscription pricing, features, or terms by giving prior notice through the service or the account’s registered email. Changes take effect on the date stated in the notice and will not alter a subscription period that has already been paid for.</p>
    <p>Subscription payments are processed through Razorpay. If a payment is debited but NammaDukaan does not show an active plan, contact us with the payment reference so we can investigate. Subscription fees are non-refundable after successful activation, except where a refund is required by law.</p>

    <h2>Acceptable use and service availability</h2>
    <p>Do not misuse the service, attempt unauthorized access, interfere with other workspaces, or use NammaDukaan unlawfully. We may restrict access when reasonably necessary to protect users, investigate misuse, comply with law, or address non-payment. We work to keep NammaDukaan available, but uninterrupted or error-free access is not guaranteed.</p>

    <h2>Your information and records</h2>
    <p>You retain responsibility for the business and customer information entered into your workspace. Keep appropriate copies of important business records and do not enter information unless you are permitted to do so. Our handling of personal information is described in the <Link to="/privacy-policy">Privacy Policy</Link>.</p>

    <h2>Changes and liability</h2>
    <p>We may update the service or these terms. Material changes will be reflected here with an updated date. To the extent permitted by applicable law, NammaDukaan is provided without a guarantee that it will meet every business or regulatory requirement, and we are not liable for indirect or consequential loss. Nothing in these terms limits liability that cannot legally be limited.</p>

    <h2>Governing law and contact</h2>
    <p>These terms are governed by the laws of India. Subject to mandatory applicable law, courts in Ranipet, Tamil Nadu, India will have jurisdiction. Questions or complaints may be sent to <a href={`mailto:${supportEmail}`}>{supportEmail}</a> or WhatsApp <a href={`https://wa.me/${supportWhatsApp.replace(/\D/g, '')}`}>{supportWhatsApp}</a>.</p>
    <p className="legal-contact">Operated by {operator}, Ranipet, Tamil Nadu, India.</p>
  </>
}

function SubscriptionPlan() {
  return <>
    <p className="eyebrow muted">NAMMADUKAAN BILLING PLAN · LAST UPDATED {subscriptionLastUpdated.toUpperCase()}</p>
    <h1>Subscription plan</h1>
    <p>Choose a manually renewed 30-day billing plan based on the number of products in your shop.</p>
    <section className="legal-plan-card">
      <p className="eyebrow muted">UP TO 50 PRODUCTS</p>
      <p className="legal-plan-price"><strong>₹299</strong><span> / month · 30 days</span></p>
      <p className="eyebrow muted">UP TO 70 PRODUCTS</p>
      <p className="legal-plan-price"><strong>₹370</strong><span> / month · 30 days</span></p>
      <p className="eyebrow muted">ENTERPRISE · 71–130 PRODUCTS</p>
      <p className="legal-plan-price"><strong>₹530</strong><span> / month · 30 days</span></p>
      <ul>
        <li>One subscription applies to the shop that purchased it.</li>
        <li>Choose ₹299 for up to 50 products, ₹370 for up to 70, or ₹530 for up to 130.</li>
        <li>An active plan is required to create invoices and record sales.</li>
        <li>Renew manually when you choose; no automatic renewal or recurring charge.</li>
        <li>Access starts after payment verification. The expiry date is shown in your workspace.</li>
        <li>Renewal adds 30 days to your access period.</li>
      </ul>
      <p>NammaDukaan, operated by {operator}, may change subscription pricing, features, or terms by giving prior notice through the service or the account’s registered email. Changes take effect on the date stated in the notice and will not alter a subscription period that has already been paid for.</p>
      <p>Payments are processed by Razorpay. Subscription fees are non-refundable after successful activation, except where required by law. For a payment that was debited but not activated, contact <a href={`mailto:${supportEmail}`}>{supportEmail}</a> with the payment reference.</p>
    </section>
    <p>See the full <Link to="/terms">Terms and Conditions</Link> and <Link to="/privacy-policy">Privacy Policy</Link>.</p>
  </>
}
