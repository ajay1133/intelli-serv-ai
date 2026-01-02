import { Queue } from 'bullmq'
import { createRedisConnection } from './redis.js'

export type ConsumerMessageJob = {
  requestId: string
  tenantApiKey: string
  consumerApiKey: string
  agentId: string
  prompt: string
  dataType: 'TEXT' | 'AUDIO'
  audioS3Key?: string
}

export const CONSUMER_QUEUE_NAME = 'consumer-messages'

export function getConsumerQueue() {
  const connection = createRedisConnection()
  return new Queue<ConsumerMessageJob>(CONSUMER_QUEUE_NAME, { connection })
}
