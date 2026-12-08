import vine from '@vinejs/vine'

export const MAX_SHARE_PAYLOAD = 64 * 1024
export const MAX_SHARE_HOURS = 7 * 24

export const createShareValidator = vine.compile(
  vine.object({
    payload: vine
      .string()
      .maxLength(MAX_SHARE_PAYLOAD)
      .regex(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/),
    expiresInHours: vine.number().withoutDecimals().min(1).max(MAX_SHARE_HOURS),
  })
)
