export const MAIL_QUEUE = 'MAIL_QUEUE'
export const DEFAULT_MAIL_QUEUE_NAME = 'MAIL'
export const DEFAULT_MAIL_JOB_NAME = 'SEND_MAIL'

export const QueueRegistry = {
  MAIL: DEFAULT_MAIL_QUEUE_NAME
} as const

export const QueueJobsRegistry = {
  MAIL: {
    SEND_MAIL: DEFAULT_MAIL_JOB_NAME
  }
} as const
