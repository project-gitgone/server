import crypto from 'node:crypto'
import OutdatedCliException from '#exceptions/outdated_cli_exception'

export const IDENTITY_KEY_PREFIX = 'gg3:'
const IDENTITY_KEY = /^gg3:[A-Za-z0-9_-]+$/
const WRAP = /^v3\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

export const isIdentityKey = (value: string | null | undefined) =>
  !!value && IDENTITY_KEY.test(value)

export function assertCurrentCrypto({
  publicKeys = [],
  wraps = [],
}: {
  publicKeys?: string[]
  wraps?: string[]
}) {
  if (!publicKeys.every(isIdentityKey) || !wraps.every((wrap) => WRAP.test(wrap))) {
    throw new OutdatedCliException()
  }
}

export const continuityMessage = (userId: string, publicKey: string) =>
  Buffer.from(`gitgone/v3/continuity\0${userId}\0${publicKey}`)

export function verifyContinuity(
  legacyPublicKey: string,
  userId: string,
  publicKey: string,
  signature: string
) {
  try {
    return crypto.verify(
      'sha256',
      continuityMessage(userId, publicKey),
      { key: legacyPublicKey, padding: crypto.constants.RSA_PKCS1_PSS_PADDING },
      Buffer.from(signature, 'base64')
    )
  } catch {
    return false
  }
}
