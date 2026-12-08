import crypto from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import User from '#models/user'
import UserDevice from '#models/user_device'
import DevicePairing from '#models/device_pairing'

export const PAIRING_MINUTES = 10
export const CHALLENGE_SECONDS = 60
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex')

export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function pairingCode() {
  const chars = Array.from(
    crypto.randomBytes(8),
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]
  )
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`
}

export const loginMessage = (deviceId: string, nonce: string) =>
  Buffer.from(`gitgone/v3/login\0${deviceId}\0${nonce}`)

export function verifyDeviceSignature(publicKey: string, message: Buffer, signature: string) {
  try {
    return crypto.verify(null, message, publicKey, Buffer.from(signature, 'base64'))
  } catch {
    return false
  }
}

export function isEd25519PublicKey(value: string) {
  try {
    return crypto.createPublicKey(value).asymmetricKeyType === 'ed25519'
  } catch {
    return false
  }
}

export const deviceTokenName = (deviceId: string) => `device:${deviceId}`

export async function deleteDevices(
  query: { userId?: string; deviceId?: string },
  client?: TransactionClientContract
) {
  const run = async (trx: TransactionClientContract) => {
    const devices = UserDevice.query({ client: trx })
    if (query.userId) devices.where('user_id', query.userId)
    if (query.deviceId) devices.where('id', query.deviceId)
    const found = await devices.clone().select('id')
    const ids = found.map((device) => device.id)
    if (ids.length > 0) {
      await trx
        .from('auth_access_tokens')
        .whereIn(
          'name',
          ids.map((id) => deviceTokenName(id))
        )
        .delete()
    }
    await devices.delete()
    if (query.userId) {
      await DevicePairing.query({ client: trx }).where('user_id', query.userId).delete()
    }
    return ids.length
  }
  return client ? run(client) : db.transaction(run)
}

export const activeUser = (id: string) =>
  User.query().where('id', id).whereNull('deleted_at').first()
