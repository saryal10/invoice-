import nodemailer, { type Transporter } from 'nodemailer';

export interface EmailAttachment {
  filename: string;
  contentBase64: string;
  contentType: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  attachment?: EmailAttachment;
}

export interface SendEmailResult {
  status: 'SENT' | 'LOGGED';
  provider: string;
  messageId: string;
  timestamp: string;
}

/**
 * Modular EmailService adapter interface.
 * Supports Resend REST API, SMTP via Nodemailer, or LoggedConsoleAdapter when unconfigured.
 */
export interface EmailServiceAdapter {
  readonly name: string;
  sendEmail(input: SendEmailInput): Promise<SendEmailResult>;
}

class ResendEmailAdapter implements EmailServiceAdapter {
  public readonly name = 'ResendEmailAdapter';
  constructor(private readonly apiKey: string, private readonly fromAddress: string) {}

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const body: Record<string, unknown> = {
      from: this.fromAddress,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    };
    if (input.attachment) {
      body.attachments = [
        {
          filename: input.attachment.filename,
          content: input.attachment.contentBase64,
        },
      ];
    }

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Resend API error (${resp.status}): ${errText}`);
    }

    const data = (await resp.json()) as { id?: string };
    return {
      status: 'SENT',
      provider: this.name,
      messageId: data.id || `resend_${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
  }
}

class SmtpEmailAdapter implements EmailServiceAdapter {
  public readonly name = 'SmtpEmailAdapter';
  private readonly transporter: Transporter;

  constructor(
    host: string,
    port: number,
    user: string,
    pass: string,
    private readonly fromAddress: string
  ) {
    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const info = await this.transporter.sendMail({
      from: this.fromAddress,
      to: input.to,
      subject: input.subject,
      text: input.text,
      attachments: input.attachment
        ? [
            {
              filename: input.attachment.filename,
              content: Buffer.from(input.attachment.contentBase64, 'base64'),
              contentType: input.attachment.contentType,
            },
          ]
        : [],
    });

    return {
      status: 'SENT',
      provider: this.name,
      messageId: info.messageId || `smtp_${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
  }
}

class LoggedConsoleEmailAdapter implements EmailServiceAdapter {
  public readonly name = 'LoggedConsoleEmailAdapter';

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const messageId = `msg_local_${Date.now()}`;
    console.info(
      `[EmailService:${this.name}] Dispatched email`,
      JSON.stringify({
        messageId,
        to: input.to,
        subject: input.subject,
        hasAttachment: Boolean(input.attachment),
        attachmentFilename: input.attachment?.filename ?? null,
      })
    );
    return {
      status: 'LOGGED',
      provider: this.name,
      messageId,
      timestamp: new Date().toISOString(),
    };
  }
}

export function createEmailService(): EmailServiceAdapter {
  const provider = (process.env.EMAIL_PROVIDER || 'console').toLowerCase();
  const from = process.env.EMAIL_FROM || 'billing@northbridgesystems.io';

  if (provider === 'resend' && process.env.RESEND_API_KEY) {
    return new ResendEmailAdapter(process.env.RESEND_API_KEY, from);
  }

  if (provider === 'smtp' && process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT || '587');
    return new SmtpEmailAdapter(
      process.env.SMTP_HOST,
      Number.isFinite(port) ? port : 587,
      process.env.SMTP_USER || '',
      process.env.SMTP_PASS || '',
      from
    );
  }

  return new LoggedConsoleEmailAdapter();
}
