import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class OutdatedCliException extends Exception {
  static status = 422
  static code = 'CLI_OUTDATED'

  constructor() {
    super(
      'This server only accepts post-quantum keys. Update the GitGone CLI: npm install -g @project-gitgone/cli'
    )
  }

  async handle(error: this, ctx: HttpContext) {
    ctx.response.status(422).send({ code: 'CLI_OUTDATED', message: error.message })
  }
}
