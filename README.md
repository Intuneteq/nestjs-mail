# NestJS Mail Service

A fully-featured, reusable NestJS mail module supporting **SMTP**, **AWS SES**, and **Mailgun** with **queue-based sending**, **dynamic transport selection**, and **templated mailables**. Designed to integrate seamlessly with **NestJS projects**.

---

## Features

* **Multiple mail transports**: SMTP, SES, Mailgun
* **Queue support**: Asynchronous mail dispatch with BullMQ
* **Mailables**: Reusable classes for emails with:

  * Envelope (to, from, cc, bcc, replyTo)
  * Content (HTML or text templates)
  * Attachments
  * Headers
* **Dynamic transport selection**: Send via default client or custom client at runtime
* **Async or sync configuration** via environment variables or programmatic config
* **Strategy-based architecture**: Easily extendable to new mail services

---

## Installation

```bash
npm install nestjs-mail-service
```

---

## Configuration

### Environment Variables

```env
MAIL_FROM_ADDRESS=your@email.com
MAIL_FROM_NAME=Your App
DEFAULT_MAILER=smtp

SMTP_HOST=smtp.example.com
SMTP_EMAIL=username
SMTP_PASSWORD=password

MAILGUN_API_KEY=key-xxxx
MAILGUN_DOMAIN=mg.example.com
```

---

### Mail Module Configuration

#### Synchronous Configuration

```ts
import { MailModule } from '@intune/nestjs/mail'
import mailConfig from './config/mail.config'

@Module({
  imports: [
    MailModule.register(mailConfig())
  ]
})
export class AppModule {}
```

#### Asynchronous Configuration

```ts
import { MailModule } from '@intune/nestjs/mail'
import { mailConfigAsync } from './config/mail.config'

@Module({
  imports: [
    MailModule.registerAsync(mailConfigAsync)
  ]
})
export class AppModule {}
```

#### Queue Configuration

If you want to queue emails, configure the queue at the module level and optionally set a job name per mail client.

```ts
import { MailModule } from '@intune/nestjs/mail'

@Module({
  imports: [
    MailModule.register({
      from: {
        address: 'hello@example.com',
        name: 'Example App'
      },
      default: 'primary',
      queue: {
        name: 'notifications',
        defaultJobName: 'send-mail'
      },
      clients: {
        primary: {
          transport: 'smtp',
          host: 'smtp.example.com',
          port: 587,
          auth: {
            user: 'username',
            pass: 'password'
          },
          jobName: 'send-transactional-mail',
          queueOptions: {
            attempts: 5
          }
        }
      }
    })
  ]
})
export class AppModule {}
```

---

## Usage

### Sending an Email Directly

```ts
import { Injectable } from '@nestjs/common'
import { MailService, Mailable } from '@intune/nestjs/mail'

@Injectable()
export class ExampleService {
  constructor(private readonly mailService: MailService) {}

  async sendMail(mail: Mailable) {
    await this.mailService.send(mail)
  }
}
```

### Queueing an Email

```ts
await this.mailService.queue(mail)
```

The job name is resolved in this order:

* `client.jobName`
* `queue.defaultJobName`
* built-in fallback: `SEND_MAIL`

### Sending via a Specific Client

```ts
const transporter = this.mailService.getTransporter('primary')
await transporter.send(mail)
```

---

## Mailables

Mailables are reusable email templates. Each mailable must implement:

* `envelope()`: Define `from`, `to`, `cc`, `bcc`, etc.
* `content()`: Return HTML/text content
* `attachments()`: Return attachments
* `headers()`: Return custom headers

Example:

```ts
import { Content, Envelope, Mailable } from '@intune/nestjs/mail'

export class WelcomeEmail extends Mailable {
  constructor(private readonly user: any) { super() }

  envelope() {
    return new Envelope({ to: this.user.email, subject: 'Welcome!' })
  }

  content() {
    return new Content({ html: 'emails.welcome', with: { name: this.user.name } })
  }

  attachments() {
    return []
  }

  headers() {
    return []
  }
}
```

---

## Mail Strategies

* **SMTP** – Uses `nodemailer`
* **SES** – AWS SES via `@aws-sdk/client-sesv2`
* **Mailgun** – via `mailgun.js`

All strategies implement:

* `send(mail: Mailable)`
* `queue(mail: Mailable)`
* `sendMessage(message: MailMessageUnion)`
* `setOptions(options: MailClientOptions)`

---

## Queue System

The library gives you the producer and the default processing logic, but your application owns the concrete BullMQ consumer.

### 1. Configure BullMQ in Your App

This package does not create the Redis connection for BullMQ. Configure BullMQ in your app as usual.

```ts
import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { MailModule } from '@intune/nestjs/mail'

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: '127.0.0.1',
        port: 6379
      }
    }),
    MailModule.register({
      from: {
        address: 'hello@example.com',
        name: 'Example App'
      },
      default: 'primary',
      queue: {
        name: 'notifications',
        defaultJobName: 'send-mail'
      },
      clients: {
        primary: {
          transport: 'smtp',
          host: 'smtp.example.com',
          port: 587,
          auth: {
            user: 'username',
            pass: 'password'
          }
        }
      }
    })
  ]
})
export class AppModule {}
```

### 2. Queue Mail from Your Service

Use `mailService.queue(...)` to enqueue a mailable with the default mail client.

```ts
import { Injectable } from '@nestjs/common'
import { MailService } from '@intune/nestjs/mail'
import { WelcomeEmail } from './mail/welcome.email'

@Injectable()
export class UsersService {
  constructor(private readonly mailService: MailService) {}

  async sendWelcomeEmail(user: { email: string; name: string }) {
    await this.mailService.queue(new WelcomeEmail(user))
  }
}
```

If you want to queue against a specific client, use `getTransporter(...)` and call `queue(...)` on that strategy.

```ts
const transporter = this.mailService.getTransporter('primary')
await transporter.queue(mail)
```

### 3. Create a Consumer in Your App

Extend `AbstractMailQueueConsumer`, then attach the queue metadata with `@Processor(...)` in your application.

```ts
import { OnWorkerEvent, Processor } from '@nestjs/bullmq'
import { Job } from 'bullmq'
import { AbstractMailQueueConsumer, MailQueueService } from '@intune/nestjs/mail'

@Processor('notifications')
export class AppMailConsumer extends AbstractMailQueueConsumer {
  constructor(mailQueueService: MailQueueService) {
    super(mailQueueService)
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    console.log(`Mail job completed: ${job.id}`)
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    console.error(`Mail job failed: ${job?.id}`, error.message)
  }
}
```

Register the consumer in a module:

```ts
import { Module } from '@nestjs/common'
import { AppMailConsumer } from './queues/app-mail.consumer'

@Module({
  providers: [AppMailConsumer]
})
export class QueueWorkersModule {}
```

### 4. Override `process(...)` When You Need Custom Behavior

The base consumer already knows how to send the queued mail payload through `MailQueueService`. Override `process(...)` only when you need extra workflow around the default behaviour.

```ts
import { Processor } from '@nestjs/bullmq'
import { Job } from 'bullmq'
import { AbstractMailQueueConsumer, MailQueuePayload, MailQueueService } from '@intune/nestjs/mail'

@Processor('notifications')
export class CustomMailConsumer extends AbstractMailQueueConsumer {
  constructor(mailQueueService: MailQueueService) {
    super(mailQueueService)
  }

  async process(job: Job<MailQueuePayload>) {
    console.log(`Processing mail job: ${job.name}`)
    return super.process(job)
  }
}
```

### How It Fits Together

* `MailModule` registers the producer against your configured queue name.
* `MailService.queue(...)` pushes a mail payload into that queue.
* Your app provides the concrete `@Processor(...)` consumer class.
* `AbstractMailQueueConsumer` gives you the default mail-sending `process()` implementation.

---

## Extending the Module

You can add new mail strategies by implementing the `MailStrategy` interface and registering them with the module:

```ts
@Injectable()
export class CustomMailStrategy implements MailStrategy {
  // implement send, queue, sendMessage, setOptions
}
```

---

## License

MIT License

---

This README captures:

* Features
* Configuration options
* Usage examples (sync & async, queue, custom transport)
* Mailables structure
* Queue architecture
* Extensibility

---
