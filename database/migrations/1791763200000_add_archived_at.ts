import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    for (const table of ['projects', 'environments']) {
      this.schema.alterTable(table, (t) => {
        t.timestamp('archived_at').nullable()
      })
    }
  }

  async down() {
    for (const table of ['projects', 'environments']) {
      this.schema.alterTable(table, (t) => {
        t.dropColumn('archived_at')
      })
    }
  }
}
