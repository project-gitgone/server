import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('user_devices', (table) => {
      table.string('id').primary()
      table.string('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('name').notNullable()
      table.text('auth_public_key').notNullable()
      table.text('encrypted_identity').notNullable()
      table.string('challenge_hash').nullable()
      table.timestamp('challenge_expires_at').nullable()
      table.timestamp('last_used_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
      table.index(['user_id'])
    })

    this.schema.createTable('device_pairings', (table) => {
      table.string('id').primary()
      table.string('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('code_hash').notNullable().unique()
      table.string('claim_secret_hash').nullable()
      table.string('device_name').nullable()
      table.text('auth_public_key').nullable()
      table.text('kem_public_key').nullable()
      table.string('device_id').nullable()
      table.text('wrapped_identity').nullable()
      table.string('status').notNullable()
      table.timestamp('expires_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable('device_pairings')
    this.schema.dropTable('user_devices')
  }
}
