import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('shared_secrets', (table) => {
      table.string('id').primary()
      table.text('payload').notNullable()
      table.string('created_by').nullable().references('id').inTable('users').onDelete('SET NULL')
      table.timestamp('expires_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.index(['expires_at'])
    })

    this.schema.createTable('secret_exposures', (table) => {
      table.increments('id')
      table
        .string('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE')
      table.string('environment').notNullable()
      table.string('user_id').notNullable()
      table.string('user_label').notNullable()
      table.integer('version').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('resolved_at').nullable()
      table.index(['project_id', 'environment'])
    })
  }

  async down() {
    this.schema.dropTable('secret_exposures')
    this.schema.dropTable('shared_secrets')
  }
}
