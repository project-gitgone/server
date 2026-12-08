import vine from '@vinejs/vine'

const name = () => vine.string().trim().minLength(1).maxLength(64)
const key = () => vine.string().maxLength(4096)

export const registerDeviceValidator = vine.compile(
  vine.object({ name: name(), authPublicKey: key(), encryptedIdentity: vine.string() })
)

export const renameDeviceValidator = vine.compile(vine.object({ name: name() }))

export const deviceChallengeValidator = vine.compile(vine.object({ deviceId: vine.string() }))

export const deviceLoginValidator = vine.compile(
  vine.object({ deviceId: vine.string(), nonce: vine.string(), signature: vine.string() })
)

export const claimPairingValidator = vine.compile(
  vine.object({
    code: vine.string().trim(),
    name: name(),
    authPublicKey: key(),
    kemPublicKey: vine.string(),
  })
)

export const approvePairingValidator = vine.compile(vine.object({ wrappedIdentity: vine.string() }))

export const collectPairingValidator = vine.compile(vine.object({ secret: vine.string() }))
