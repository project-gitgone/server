import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, column } from '@adonisjs/lucid/orm'
import crypto from 'node:crypto'

export default class SharedSecret extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare payload: string

  @column()
  declare createdBy: string | null

  @column.dateTime()
  declare expiresAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @beforeCreate()
  static assignId(share: SharedSecret) {
    share.id = crypto.randomBytes(16).toString('base64url')
  }
}
