import IORedis from 'ioredis'

export function createRedisConnection() {
  const url = (process.env.REDIS_URL ?? '').trim()
  if (!url) {
    throw new Error('REDIS_URL is not set')
  }

  return new IORedis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  })
}
