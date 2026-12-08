import crypto from 'node:crypto'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import User from '#models/user'
import UserDevice from '#models/user_device'
import DevicePairing from '#models/device_pairing'
import { audit } from '#services/audit'
import { assertCurrentCrypto, isIdentityKey } from '#services/identity'
import {
  CHALLENGE_SECONDS,
  PAIRING_MINUTES,
  activeUser,
  deleteDevices,
  deviceTokenName,
  isEd25519PublicKey,
  loginMessage,
  normalizeCode,
  pairingCode,
  sha256,
  verifyDeviceSignature,
} from '#services/devices'
import {
  approvePairingValidator,
  claimPairingValidator,
  collectPairingValidator,
  deviceChallengeValidator,
  deviceLoginValidator,
  registerDeviceValidator,
  renameDeviceValidator,
} from '#validators/device'

const NOT_MIGRATED = {
  code: 'CLI_OUTDATED',
  message: 'Unlock your vault with an up-to-date GitGone CLI first.',
}
const INVALID_PAIRING = { message: 'Invalid or expired pairing code.' }

const serializeDevice = (device: UserDevice, currentName?: string) => ({
  id: device.id,
  name: device.name,
  createdAt: device.createdAt,
  lastUsedAt: device.lastUsedAt,
  current: currentName === deviceTokenName(device.id),
})

async function ownDevice({ auth, params }: HttpContext) {
  return UserDevice.query().where('id', params.id).where('user_id', auth.getUserOrFail().id).first()
}

async function ownPairing({ auth, params }: HttpContext) {
  const pairing = await DevicePairing.query()
    .where('id', params.id)
    .where('user_id', auth.getUserOrFail().id)
    .first()
  return pairing && !pairing.isExpired ? pairing : null
}

const isWrappedIdentity = (value: string) => {
  try {
    assertCurrentCrypto({ wraps: [value] })
    return true
  } catch {
    return false
  }
}

export default class DevicesController {
  async index({ auth, response }: HttpContext) {
    const user = auth.use('api').getUserOrFail()
    const devices = await UserDevice.query().where('user_id', user.id).orderBy('created_at')
    const current = user.currentAccessToken.name ?? undefined
    return response.ok(devices.map((device) => serializeDevice(device, current)))
  }

  async store(ctx: HttpContext) {
    const { auth, request, response } = ctx
    const user = auth.getUserOrFail()
    if (!isIdentityKey(user.publicKey)) return response.conflict(NOT_MIGRATED)
    const payload = await request.validateUsing(registerDeviceValidator)
    if (
      !isEd25519PublicKey(payload.authPublicKey) ||
      !isWrappedIdentity(payload.encryptedIdentity)
    ) {
      return response.unprocessableEntity({ message: 'Invalid device keys.' })
    }
    const device = await UserDevice.create({ userId: user.id, ...payload })
    await audit(ctx, 'devices.add', { targetType: 'device', targetId: device.id })
    return response.created(serializeDevice(device))
  }

  async update(ctx: HttpContext) {
    const { request, response } = ctx
    const device = await ownDevice(ctx)
    if (!device) return response.notFound({ message: 'Unknown device.' })
    const { name } = await request.validateUsing(renameDeviceValidator)
    device.name = name
    await device.save()
    await audit(ctx, 'devices.rename', { targetType: 'device', targetId: device.id })
    return response.ok(serializeDevice(device))
  }

  async destroy(ctx: HttpContext) {
    const { response } = ctx
    const device = await ownDevice(ctx)
    if (!device) return response.notFound({ message: 'Unknown device.' })
    await deleteDevices({ deviceId: device.id })
    await audit(ctx, 'devices.revoke', { targetType: 'device', targetId: device.id })
    return response.ok({ message: 'Device revoked.' })
  }

  async identity(ctx: HttpContext) {
    const device = await ownDevice(ctx)
    if (!device)
      return ctx.response.notFound({ code: 'DEVICE_REVOKED', message: 'Unknown device.' })
    return ctx.response.ok({ encryptedIdentity: device.encryptedIdentity })
  }

  async challenge({ request, response }: HttpContext) {
    const { deviceId } = await request.validateUsing(deviceChallengeValidator)
    const nonce = crypto.randomBytes(32).toString('base64url')
    await UserDevice.query()
      .where('id', deviceId)
      .update({
        challenge_hash: sha256(nonce),
        challenge_expires_at: DateTime.now().plus({ seconds: CHALLENGE_SECONDS }).toSQL(),
      })
    return response.ok({ nonce })
  }

  async login(ctx: HttpContext) {
    const { request, response } = ctx
    const { deviceId, nonce, signature } = await request.validateUsing(deviceLoginValidator)
    const failed = () =>
      response.unauthorized({ code: 'DEVICE_LOGIN_FAILED', message: 'This device cannot log in.' })

    const device = await db.transaction(async (trx) => {
      const found = await UserDevice.query({ client: trx })
        .where('id', deviceId)
        .forUpdate()
        .first()
      if (
        !found?.challengeHash ||
        !found.challengeExpiresAt ||
        found.challengeExpiresAt < DateTime.now() ||
        found.challengeHash !== sha256(nonce)
      ) {
        return null
      }
      found.merge({ challengeHash: null, challengeExpiresAt: null })
      await found.useTransaction(trx).save()
      return verifyDeviceSignature(found.authPublicKey, loginMessage(deviceId, nonce), signature)
        ? found
        : null
    })
    if (!device) return failed()
    const user = await activeUser(device.userId)
    if (!user || !isIdentityKey(user.publicKey)) return failed()

    device.lastUsedAt = DateTime.now()
    await device.save()
    const token = await User.accessTokens.create(user, ['*'], {
      name: deviceTokenName(device.id),
    })
    await audit(ctx, 'auth.device', {
      actor: { type: 'user', id: user.id, label: user.email },
      targetType: 'device',
      targetId: device.id,
    })
    return response.ok({
      token,
      user: user.toAuthJSON(),
      encryptedIdentity: device.encryptedIdentity,
    })
  }

  async createPairing({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    if (!isIdentityKey(user.publicKey)) return response.conflict(NOT_MIGRATED)
    const code = pairingCode()
    const pairing = await DevicePairing.create({
      userId: user.id,
      codeHash: sha256(normalizeCode(code)),
      status: 'open',
      expiresAt: DateTime.now().plus({ minutes: PAIRING_MINUTES }),
    })
    return response.created({ id: pairing.id, code, expiresAt: pairing.expiresAt })
  }

  async claimPairing({ request, response }: HttpContext) {
    const payload = await request.validateUsing(claimPairingValidator)
    if (!isEd25519PublicKey(payload.authPublicKey) || !isIdentityKey(payload.kemPublicKey)) {
      return response.unprocessableEntity({ message: 'Invalid device keys.' })
    }
    const secret = crypto.randomBytes(32).toString('base64url')
    const claimed = await db.transaction(async (trx) => {
      const pairing = await DevicePairing.query({ client: trx })
        .where('code_hash', sha256(normalizeCode(payload.code)))
        .forUpdate()
        .first()
      if (!pairing || pairing.status !== 'open' || pairing.isExpired) return null
      pairing.merge({
        status: 'claimed',
        claimSecretHash: sha256(secret),
        deviceName: payload.name,
        authPublicKey: payload.authPublicKey,
        kemPublicKey: payload.kemPublicKey,
      })
      await pairing.useTransaction(trx).save()
      return pairing
    })
    if (!claimed) return response.notFound(INVALID_PAIRING)
    return response.ok({ id: claimed.id, secret })
  }

  async showPairing(ctx: HttpContext) {
    const pairing = await ownPairing(ctx)
    if (!pairing) return ctx.response.notFound(INVALID_PAIRING)
    return ctx.response.ok({
      status: pairing.status,
      deviceName: pairing.deviceName,
      authPublicKey: pairing.authPublicKey,
      kemPublicKey: pairing.kemPublicKey,
    })
  }

  async approvePairing(ctx: HttpContext) {
    const { request, response } = ctx
    const { wrappedIdentity } = await request.validateUsing(approvePairingValidator)
    if (!isWrappedIdentity(wrappedIdentity)) {
      return response.unprocessableEntity({ message: 'Invalid device keys.' })
    }
    const device = await db.transaction(async (trx) => {
      const pairing = await DevicePairing.query({ client: trx })
        .where('id', ctx.params.id)
        .where('user_id', ctx.auth.getUserOrFail().id)
        .forUpdate()
        .first()
      if (!pairing || pairing.status !== 'claimed' || pairing.isExpired) return null
      const created = await UserDevice.create(
        {
          userId: pairing.userId,
          name: pairing.deviceName!,
          authPublicKey: pairing.authPublicKey!,
          encryptedIdentity: wrappedIdentity,
        },
        { client: trx }
      )
      pairing.merge({ status: 'approved', deviceId: created.id, wrappedIdentity })
      await pairing.useTransaction(trx).save()
      return created
    })
    if (!device) return response.notFound(INVALID_PAIRING)
    await audit(ctx, 'devices.add', { targetType: 'device', targetId: device.id })
    return response.ok({ deviceId: device.id })
  }

  async collectPairing({ request, params, response }: HttpContext) {
    const { secret } = await request.validateUsing(collectPairingValidator)
    const result = await db.transaction(async (trx) => {
      const pairing = await DevicePairing.query({ client: trx })
        .where('id', params.id)
        .forUpdate()
        .first()
      if (!pairing?.claimSecretHash || pairing.claimSecretHash !== sha256(secret)) return null
      if (pairing.status === 'claimed' && !pairing.isExpired) return { status: 'waiting' }
      if (pairing.status !== 'approved' || !pairing.wrappedIdentity) return null
      const wrappedIdentity = pairing.wrappedIdentity
      pairing.merge({ status: 'done', wrappedIdentity: null })
      await pairing.useTransaction(trx).save()
      return {
        status: 'approved',
        deviceId: pairing.deviceId,
        userId: pairing.userId,
        wrappedIdentity,
      }
    })
    if (!result) return response.notFound(INVALID_PAIRING)
    return response.ok(result)
  }
}
