import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, column } from '@adonisjs/lucid/orm'
import { nanoid } from 'nanoid'

export type PairingStatus = 'open' | 'claimed' | 'approved' | 'done'

export default class DevicePairing extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare codeHash: string

  @column()
  declare claimSecretHash: string | null

  @column()
  declare deviceName: string | null

  @column()
  declare authPublicKey: string | null

  @column()
  declare kemPublicKey: string | null

  @column()
  declare deviceId: string | null

  @column()
  declare wrappedIdentity: string | null

  @column()
  declare status: PairingStatus

  @column.dateTime()
  declare expiresAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @beforeCreate()
  static assignId(pairing: DevicePairing) {
    pairing.id = `pair_${nanoid(12)}`
  }

  get isExpired() {
    return this.expiresAt < DateTime.now()
  }
}
