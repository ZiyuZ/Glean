const OFFLINE_PWD_HASH_KEY = 'glean_offline_pwd_hash'
const SALT = 'glean-offline-v1:'

async function hashPassword(password: string): Promise<string> {
  const input = `${SALT}${password}`
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input)
    const digest = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }

  // 非 HTTPS 局域网环境（crypto.subtle 不可用）的回退哈希
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return `fb:${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`
}

export async function saveOfflinePasswordHash(password: string): Promise<void> {
  const hashed = await hashPassword(password)
  localStorage.setItem(OFFLINE_PWD_HASH_KEY, hashed)
}

export function hasOfflinePasswordHash(): boolean {
  return Boolean(localStorage.getItem(OFFLINE_PWD_HASH_KEY))
}

export async function verifyOfflinePassword(password: string): Promise<boolean> {
  const saved = localStorage.getItem(OFFLINE_PWD_HASH_KEY)
  if (!saved) return false
  const hashed = await hashPassword(password)
  return hashed === saved
}

export function clearOfflinePasswordHash(): void {
  localStorage.removeItem(OFFLINE_PWD_HASH_KEY)
}
