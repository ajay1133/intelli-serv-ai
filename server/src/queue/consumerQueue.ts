import { Queue } from 'bullmq'
import { createRedisConnection } from './redis.js'

export type ConsumerMessageJob = {
  agentId: string
  transactionId: string
  tenantId: string
  consumerId: string
  prompt: string
}

export const CONSUMER_QUEUE_NAME = 'consumer-messages'

export function getConsumerQueue() {
  const connection = createRedisConnection()
  return new Queue<ConsumerMessageJob>(CONSUMER_QUEUE_NAME, { connection })
}
