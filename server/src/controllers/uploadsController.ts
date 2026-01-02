import type { Request, Response } from 'express'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { z } from 'zod'
import { randomUUID } from 'crypto'
import { HttpError } from '../lib/httpErrors.js'
import { createS3Client, readS3ConfigFromEnv } from '../lib/s3.js'

const presignSchema = z.object({
  contentType: z.string().min(1),
  // Optional: the client can provide a filename hint for nicer keys.
  filename: z.string().min(1).optional(),
})

export async function createPresignedUploadUrl(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const body = presignSchema.parse(req.body)

  const s3Config = readS3ConfigFromEnv()
  if (!s3Config) {
    throw new HttpError(501, 'S3_NOT_CONFIGURED', 'S3 upload is not configured (set S3_BUCKET and S3_REGION)')
  }

  const s3 = createS3Client(s3Config)

  const safeName = (body.filename ?? 'audio').replace(/[^a-zA-Z0-9._-]/g, '_')
  // NOTE: S3 keys should not start with '/'. This is an object key prefix.
  const key = `agent-uploads/audio/tenants/${tenantId}/uploads/${Date.now()}_${randomUUID()}_${safeName}`

  const command = new PutObjectCommand({
    Bucket: s3Config.bucket,
    Key: key,
    ContentType: body.contentType,
  })

  const expiresInSeconds = Number(process.env.S3_PRESIGN_EXPIRES_SECONDS ?? 900)
  const url = await getSignedUrl(s3, command, { expiresIn: expiresInSeconds })

  res.json({
    bucket: s3Config.bucket,
    key,
    method: 'PUT',
    url,
    expiresInSeconds,
    requiredHeaders: {
      'Content-Type': body.contentType,
    },
  })
}

export async function createPresignedUploadUrlV2(req: Request, res: Response) {
  const tenantId = req.tenantSubscription!.tenantId
  const body = presignSchema.parse(req.body)

  const s3Config = readS3ConfigFromEnv()
  if (!s3Config) {
    throw new HttpError(501, 'S3_NOT_CONFIGURED', 'S3 upload is not configured (set S3_BUCKET and S3_REGION)')
  }

  const s3 = createS3Client(s3Config)

  const safeName = (body.filename ?? 'audio').replace(/[^a-zA-Z0-9._-]/g, '_')
  // NOTE: S3 keys should not start with '/'. This is an object key prefix.
  const key = `agent-uploads/audio/tenants/${tenantId}/uploads/${Date.now()}_${randomUUID()}_${safeName}`

  const command = new PutObjectCommand({
    Bucket: s3Config.bucket,
    Key: key,
    ContentType: body.contentType,
  })

  const expiresInSeconds = Number(process.env.S3_PRESIGN_EXPIRES_SECONDS ?? 900)
  const url = await getSignedUrl(s3, command, { expiresIn: expiresInSeconds })

  res.json({
    bucket: s3Config.bucket,
    key,
    method: 'PUT',
    url,
    expiresInSeconds,
    requiredHeaders: {
      'Content-Type': body.contentType,
    },
  })
}
