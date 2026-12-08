import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class ArchivedException extends Exception {
  static status = 403

  static project() {
    return new ArchivedException(
      'This project is archived. Someone who manages it can restore it.',
      { code: 'PROJECT_ARCHIVED' }
    )
  }

  static environment(name: string) {
    return new ArchivedException(
      `The "${name}" environment is archived. Someone who manages the project can restore it.`,
      { code: 'ENVIRONMENT_ARCHIVED' }
    )
  }

  async handle(error: this, ctx: HttpContext) {
    ctx.response.status(403).send({ code: error.code, message: error.message })
  }
}
