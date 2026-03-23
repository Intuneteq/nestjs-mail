import { getQueueToken } from '@nestjs/bull-shared'
import { BullModule } from '@nestjs/bullmq'
import { DynamicModule, Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { CONFIG_OPTIONS } from './entities/config'
import { MAIL_STRATEGY } from './entities/strategies'
import { MailModuleAsyncOptions, MailModuleOptions } from './interface/config.interface'
import { MailService } from './mail.service'
import { MailgunMailStrategy } from './strategies/mailgun.service'
import { SesMailStrategy } from './strategies/ses.service'
import { SmtpMailStrategy } from './strategies/smtp.service'
import { MailQueueProducer } from './queue/queue-producer.service'
import { DEFAULT_MAIL_QUEUE_NAME, MAIL_QUEUE } from './queue/registry'
import { MailQueueService } from './queue/queue.service'

@Module({})
export class MailModule {
  /**
   * Synchronous registration of the MailModule.
   * Useful when configuration is available at module import time.
   */
  static register(options: MailModuleOptions): DynamicModule {
    const queueName = options.queue?.name || DEFAULT_MAIL_QUEUE_NAME

    return {
      module: MailModule,
      imports: [ConfigModule, BullModule.registerQueue({ name: queueName })],
      providers: [
        {
          provide: CONFIG_OPTIONS,
          useValue: options
        },
        {
          provide: MAIL_QUEUE,
          useExisting: getQueueToken(queueName)
        },
        {
          provide: MAIL_STRATEGY.smtp,
          useClass: SmtpMailStrategy
        },
        {
          provide: MAIL_STRATEGY.ses,
          useClass: SesMailStrategy
        },
        {
          provide: MAIL_STRATEGY.mailgun,
          useClass: MailgunMailStrategy
        },
        MailService,
        MailQueueService,
        MailQueueProducer
      ],
      exports: [MailService, MailQueueProducer, CONFIG_OPTIONS, MAIL_STRATEGY.smtp, MAIL_STRATEGY.ses, MAIL_STRATEGY.mailgun]
    }
  }

  /**
   * Asynchronous registration of the MailModule.
   * Useful when configuration depends on async providers or other modules.
   */
  static registerAsync(options: MailModuleAsyncOptions): DynamicModule {
    const configProvider = {
      provide: CONFIG_OPTIONS,
      useFactory: options.useFactory,
      inject: options.inject || []
    }

    return {
      module: MailModule,
      imports: [
        ...(options.imports || []),
        BullModule.registerQueueAsync({
          name: MAIL_QUEUE,
          inject: [CONFIG_OPTIONS],
          useFactory: async (mailOptions: MailModuleOptions) => ({
            name: mailOptions.queue?.name || DEFAULT_MAIL_QUEUE_NAME
          }),
          extraProviders: [configProvider]
        })
      ],
      providers: [
        configProvider,
        {
          provide: MAIL_QUEUE,
          useExisting: getQueueToken(MAIL_QUEUE)
        },
        {
          provide: MAIL_STRATEGY.smtp,
          useClass: SmtpMailStrategy
        },
        {
          provide: MAIL_STRATEGY.ses,
          useClass: SesMailStrategy
        },
        {
          provide: MAIL_STRATEGY.mailgun,
          useClass: MailgunMailStrategy
        },
        MailService,
        MailQueueService,
        MailQueueProducer
      ],
      exports: [MailService, MailQueueProducer, CONFIG_OPTIONS, MAIL_STRATEGY.smtp, MAIL_STRATEGY.ses, MAIL_STRATEGY.mailgun]
    }
  }
}
