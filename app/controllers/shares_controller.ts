import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import SharedSecret from '#models/shared_secret'
import User from '#models/user'
import { audit } from '#services/audit'
import { createShareValidator } from '#validators/share'

const SHARE_ID = /^[A-Za-z0-9_-]{22}$/

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>GitGone - Shared secret</title>
<link rel="stylesheet" href="/share/share.css">
</head>
<body>
<main>
<img src="/assets/logo.svg" alt="GitGone" width="40" height="40">
<h1>Someone shared a secret with you</h1>
<p id="intro">It can be opened only once. Once revealed, it is deleted from the server.</p>
<button id="reveal" type="button">Reveal the secret</button>
<div id="result" hidden>
<pre id="content"></pre>
<button id="copy" type="button">Copy</button>
</div>
<p id="error" role="alert" hidden></p>
<p class="small">Decrypted in your browser: the key is in the link after #, and never reaches the server.</p>
</main>
<script src="/share/share.js"></script>
</body>
</html>
`

const noStore = (response: HttpContext['response']) =>
  response
    .header('Cache-Control', 'no-store')
    .header('Referrer-Policy', 'no-referrer')
    .header('X-Robots-Tag', 'noindex, nofollow')

export default class SharesController {
  async store(ctx: HttpContext) {
    const { auth, request, response } = ctx
    const { payload, expiresInHours } = await request.validateUsing(createShareValidator)
    await SharedSecret.query().where('expires_at', '<', DateTime.now().toSQL()).delete()
    const share = await SharedSecret.create({
      payload,
      createdBy: auth.getUserOrFail().id,
      expiresAt: DateTime.now().plus({ hours: expiresInHours }),
    })
    await audit(ctx, 'shares.create', {
      targetType: 'share',
      targetId: share.id,
      details: { expiresInHours },
    })
    return response.created({ id: share.id, expiresAt: share.expiresAt })
  }

  async open(ctx: HttpContext) {
    const { params, response } = ctx
    noStore(response)
    const gone = () =>
      response.notFound({
        code: 'SHARE_GONE',
        message: 'This link was already opened, or it expired.',
      })
    if (!SHARE_ID.test(params.id)) return gone()
    const share = await db.transaction(async (trx) => {
      const found = await SharedSecret.query({ client: trx })
        .where('id', params.id)
        .forUpdate()
        .first()
      if (!found) return null
      await found.useTransaction(trx).delete()
      return found.expiresAt < DateTime.now() ? null : found
    })
    if (!share) return gone()
    const creator = share.createdBy ? await User.find(share.createdBy) : null
    if (!creator) return response.ok({ payload: share.payload })
    await audit(ctx, 'shares.open', {
      actor: { type: 'user', id: creator.id, label: creator.email },
      targetType: 'share',
      targetId: share.id,
    })
    return response.ok({ payload: share.payload })
  }

  async page({ response }: HttpContext) {
    noStore(response)
      .header(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
      )
      .header('Content-Type', 'text/html; charset=utf-8')
    return PAGE
  }
}
