/**
 * Full Origin check (scheme + host + port) for mutating BFF auth requests.
 * Returns true when the request is same-origin.
 */
export function isSameOriginRequest(request: Request): boolean {
  let requestOrigin: string
  try {
    requestOrigin = new URL(request.url).origin
  } catch {
    return false
  }

  const origin = request.headers.get('origin')
  if (origin) {
    return origin === requestOrigin
  }

  // Some same-origin clients omit Origin; accept Referer match or Sec-Fetch-Site.
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite === 'same-origin' || fetchSite === 'none') {
    return true
  }

  const referer = request.headers.get('referer')
  if (referer) {
    try {
      return new URL(referer).origin === requestOrigin
    } catch {
      return false
    }
  }

  return false
}
