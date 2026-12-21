const htmlEscape = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;')

function sendHtml(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300')
  res.end(body)
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return sendHtml(res, 405, 'Method not allowed')
  }

  const businessId = Array.isArray(req.query.businessId) ? req.query.businessId[0] : req.query.businessId
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId ?? '')) {
    return sendHtml(res, 404, 'Shop not found')
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !anonKey) {
    return sendHtml(res, 503, 'Shop sharing is not configured.')
  }

  try {
    const endpoint = new URL('/rest/v1/businesses', supabaseUrl)
    endpoint.searchParams.set('select', 'id,name,business_type,share_description,share_image_url')
    endpoint.searchParams.set('id', `eq.${businessId}`)
    endpoint.searchParams.set('share_enabled', 'eq.true')
    endpoint.searchParams.set('status', 'eq.active')
    endpoint.searchParams.set('limit', '1')
    const response = await fetch(endpoint, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } })
    if (!response.ok) return sendHtml(res, 502, 'Unable to load this shop profile.')
    const [shop] = await response.json()
    if (!shop) return sendHtml(res, 404, 'Shop not found or sharing is disabled.')

    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
    const protocol = req.headers['x-forwarded-proto'] || 'https'
    const origin = `${protocol}://${host}`
    let imageUrl = `${origin}/pwa-icon.svg`
    try {
      const candidate = new URL(shop.share_image_url || imageUrl, origin)
      if (candidate.protocol === 'https:' || candidate.protocol === 'http:') imageUrl = candidate.href
    } catch {
      imageUrl = `${origin}/pwa-icon.svg`
    }

    const name = htmlEscape(shop.name)
    const description = htmlEscape(shop.share_description || `${shop.name} — ${shop.business_type} shop`)
    const safeImageUrl = htmlEscape(imageUrl)
    const shareUrl = htmlEscape(`${origin}/shop/${businessId}`)
    const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#176745">
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${safeImageUrl}">
<meta property="og:image:alt" content="${name}">
<meta property="og:url" content="${shareUrl}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${name}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${safeImageUrl}">
<title>${name} · NammaDukaan</title>
</head>
<body style="margin:0;background:#f5f7f4;color:#344238;font:16px/1.6 system-ui,sans-serif">
<main style="box-sizing:border-box;max-width:760px;margin:48px auto;padding:24px">
<article style="overflow:hidden;border:1px solid #e4eae3;border-radius:20px;background:#fff;box-shadow:0 12px 40px #223a2812">
<img src="${safeImageUrl}" alt="${name}" style="display:block;width:100%;max-height:420px;object-fit:cover;background:#edf2ed">
<div style="padding:28px"><p style="margin:0 0 8px;color:#61816a;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">${htmlEscape(shop.business_type)}</p><h1 style="margin:0 0 12px;font-size:32px;line-height:1.2">${name}</h1><p style="margin:0;color:#69756b">${description}</p><a href="${htmlEscape(origin)}" style="display:inline-block;margin-top:24px;padding:12px 18px;border-radius:10px;background:#176745;color:#fff;text-decoration:none;font-weight:700">Visit NammaDukaan</a></div>
</article>
</main>
</body>
</html>`
    return sendHtml(res, 200, page)
  } catch (error) {
    console.error('Shop share preview request failed:', error)
    return sendHtml(res, 500, 'Unable to load this shop profile.')
  }
}
