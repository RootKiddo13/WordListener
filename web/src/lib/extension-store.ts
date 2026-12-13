export function getExtensionStoreUrl(): string | null {
  const url = import.meta.env.VITE_EXTENSION_STORE_URL?.trim()
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.toString()
  } catch {
    return null
  }
}
