import { S3Client } from '@aws-sdk/client-s3'

export type S3Config = {
  bucket: string
  region: string
  endpoint?: string
  accessKeyId?: string
  secretAccessKey?: string
  forcePathStyle?: boolean
}

export function readS3ConfigFromEnv(): S3Config | null {
  const bucket = (process.env.S3_BUCKET ?? '').trim()
  const region = (process.env.S3_REGION ?? '').trim()

  if (!bucket || !region) return null

  const endpoint = (process.env.S3_ENDPOINT ?? '').trim() || undefined
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID ?? '').trim() || undefined
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY ?? '').trim() || undefined
  const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? '').trim() === '1'

  return { bucket, region, endpoint, accessKeyId, secretAccessKey, forcePathStyle }
}

export function createS3Client(config: S3Config): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials:
      config.accessKeyId && config.secretAccessKey
        ? {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
          }
        : undefined,
  })
}
