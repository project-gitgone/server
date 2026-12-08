import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, column } from '@adonisjs/lucid/orm'
import { nanoid } from 'nanoid'

export default class UserDevice extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare name: string

  @column({ serializeAs: null })
  declare authPublicKey: string

  @column({ serializeAs: null })
  declare encryptedIdentity: string

  @column({ serializeAs: null })
  declare challengeHash: string | null

  @column.dateTime({ serializeAs: null })
  declare challengeExpiresAt: DateTime | null

  @column.dateTime()
  declare lastUsedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @beforeCreate()
  static assignId(device: UserDevice) {
    device.id = `dev_${nanoid(12)}`
  }
}
