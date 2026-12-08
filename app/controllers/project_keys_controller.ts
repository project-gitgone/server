import { audit } from '#services/audit'
import type { HttpContext } from '@adonisjs/core/http'
import Project from '#models/project'
import User, { V2_KEY_ENCRYPTION_ALGO } from '#models/user'
import { hasKeyHolders, projectKeyring, saveUserKey } from '#services/keyring'
import { permit } from '#abilities/main'
import { ANY_ENVIRONMENT } from '#services/rbac/resolve'
import {
  migrateIdentityValidator,
  setupProjectKeyValidator,
  uploadPublicKeyValidator,
} from '#validators/key'
import db from '@adonisjs/lucid/services/db'
import ProjectKey from '#models/project_key'
import EnvironmentKey from '#models/environment_key'
import { assertCurrentCrypto, isIdentityKey, verifyContinuity } from '#services/identity'

export default class ProjectKeysController {
  async uploadPublicKey({ request, auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(uploadPublicKeyValidator)
    assertCurrentCrypto({ publicKeys: [payload.publicKey] })

    const keys =
      payload.encryptedPrivateKey && payload.kdf
        ? {
            encrypted_private_key: payload.encryptedPrivateKey,
            key_salt: null,
            key_encryption_algo: V2_KEY_ENCRYPTION_ALGO,
            crypto_version: 2,
            kdf_params: JSON.stringify(payload.kdf),
          }
        : payload.encryptedPrivateKey
          ? {
              encrypted_private_key: payload.encryptedPrivateKey,
              key_salt: payload.keySalt || null,
              key_encryption_algo: payload.keyEncryptionAlgo || 'aes-256-gcm',
            }
          : {}

    const updated = await User.query()
      .where('id', user.id)
      .whereNull('public_key')
      .update({ public_key: payload.publicKey, ...keys })
    if (!Number(updated[0] ?? 0)) {
      return response.conflict({ message: 'Keys are already set for this account' })
    }

    return response.ok({ message: 'Keys updated successfully' })
  }

  async getVault({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()

    if (!user.encryptedPrivateKey) {
      return response.notFound({ message: 'No private key vault found for this user.' })
    }

    return response.ok({
      encryptedPrivateKey: user.encryptedPrivateKey,
      keySalt: user.keySalt,
      keyEncryptionAlgo: user.keyEncryptionAlgo,
      cryptoVersion: user.cryptoVersion,
      kdfParams: user.kdfParams,
    })
  }

  async setupProjectKey({ request, params, auth, bouncer, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const project = await Project.findOrFail(params.projectId)

    if (await bouncer.denies(permit, 'env.read', { project, environment: ANY_ENVIRONMENT })) {
      return response.forbidden({ message: 'Access denied' })
    }

    const payload = await request.validateUsing(setupProjectKeyValidator)
    assertCurrentCrypto({ wraps: [payload.encryptedKey] })
    const keyring = projectKeyring(project)
    if (await hasKeyHolders(keyring)) {
      return response.conflict({
        message:
          'This project already has a key. Ask a member who holds it to run "gitgone key share".',
      })
    }

    await saveUserKey(keyring, user.id, payload.encryptedKey)

    await audit({ auth, request }, 'keys.setup', { projectId: project.id })
    return response.ok({ message: 'Project Key set for you' })
  }

  async mine({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const projectKeys = await ProjectKey.query().where('user_id', user.id)
    const environmentKeys = await EnvironmentKey.query()
      .where('environment_keys.user_id', user.id)
      .join('environments', 'environments.id', 'environment_keys.environment_id')
      .select('environment_keys.*', 'environments.project_id', 'environments.name')
    return response.ok({
      projectKeys: projectKeys.map((key) => ({
        projectId: key.projectId,
        encryptedKey: key.encryptedKey,
      })),
      environmentKeys: environmentKeys.map((key) => ({
        environmentId: key.environmentId,
        projectId: key.$extras.project_id as string,
        environment: key.$extras.name as string,
        encryptedKey: key.encryptedKey,
      })),
    })
  }

  async migrate({ request, auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    if (isIdentityKey(user.publicKey)) {
      return response.conflict({
        code: 'ALREADY_MIGRATED',
        message: 'This account already uses post-quantum keys.',
      })
    }
    if (!user.publicKey || user.cryptoVersion !== 2) {
      return response.conflict({
        message: 'Log in again with an up-to-date CLI to upgrade your account first.',
      })
    }
    const payload = await request.validateUsing(migrateIdentityValidator)
    assertCurrentCrypto({
      publicKeys: [payload.publicKey],
      wraps: [...payload.projectKeys, ...payload.environmentKeys].map((key) => key.encryptedKey),
    })
    if (!verifyContinuity(user.publicKey, user.id, payload.publicKey, payload.continuity)) {
      return response.unprocessableEntity({
        message: 'The new key is not signed by your current key.',
      })
    }

    return db.transaction(async (trx) => {
      const projectKeys = await ProjectKey.query({ client: trx })
        .where('user_id', user.id)
        .forUpdate()
      const environmentKeys = await EnvironmentKey.query({ client: trx })
        .where('user_id', user.id)
        .forUpdate()
      const same = (held: string[], sent: string[]) =>
        held.length === sent.length &&
        new Set(sent).size === sent.length &&
        sent.every((id) => held.includes(id))
      if (
        !same(
          projectKeys.map((key) => key.projectId),
          payload.projectKeys.map((key) => key.projectId)
        ) ||
        !same(
          environmentKeys.map((key) => key.environmentId),
          payload.environmentKeys.map((key) => key.environmentId)
        )
      ) {
        return response.conflict({
          message: 'Your keys changed during the migration. Please retry.',
        })
      }

      for (const key of payload.projectKeys) {
        await ProjectKey.query({ client: trx })
          .where('user_id', user.id)
          .where('project_id', key.projectId)
          .update({ encrypted_key: key.encryptedKey })
      }
      for (const key of payload.environmentKeys) {
        await EnvironmentKey.query({ client: trx })
          .where('user_id', user.id)
          .where('environment_id', key.environmentId)
          .update({ encrypted_key: key.encryptedKey })
      }
      user.useTransaction(trx)
      user.merge({
        legacyPublicKey: user.publicKey,
        publicKey: payload.publicKey,
        keyContinuity: payload.continuity,
        encryptedPrivateKey: payload.encryptedPrivateKey,
      })
      await user.save()
      await audit({ auth, request }, 'keys.migrate', {
        details: {
          projectKeys: payload.projectKeys.length,
          environmentKeys: payload.environmentKeys.length,
        },
        client: trx,
      })
      return response.ok({ user: user.toAuthJSON() })
    })
  }
}
