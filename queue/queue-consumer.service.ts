import { Job, JobProgress } from 'bullmq'
import { WorkerHost } from '@nestjs/bullmq'

import { MailQueuePayload } from '../interface/queue.interface'
import { MailQueueService } from './queue.service'

/**
 * Base BullMQ consumer that applications can extend and decorate with
 * their own @Processor() metadata and worker event listeners.
 */
export abstract class AbstractMailQueueConsumer extends WorkerHost {
  constructor(private readonly mailQueueService: MailQueueService) {
    super()
  }

  /**
   * Default job processor for queued mail payloads.
   * Consumers can override this method when they need custom behaviour.
   */
  async process(job: Job<MailQueuePayload, JobProgress, string>): Promise<JobProgress> {
    await this.reportProgress(job, 0)
    await this.mailQueueService.send(job.data)
    await this.reportProgress(job, 100)

    return 100
  }

  /**
   * Helper for publishing worker progress from the default processor.
   */
  protected async reportProgress(job: Job<MailQueuePayload, JobProgress, string>, value: number): Promise<void> {
    await job.updateProgress(value)
  }
}

export { AbstractMailQueueConsumer as MailQueueConsumer }
