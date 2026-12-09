import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { createEmailService } from './src/features/email/emailService';
import { planQuoteStatusTransition, QuoteLockViolationError } from './src/features/quotes/quoteLock';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sendEmailRequestSchema = z.object({
  to: z.string().email().max(200),
  subject: z.string().trim().min(1).max(240),
  message: z.string().trim().min(1).max(4000),
  documentType: z.enum(['QUOTE', 'INVOICE', 'RECEIPT']),
  documentId: z.string().min(1).max(128),
  documentNumber: z.string().min(1).max(60),
  pdfBase64: z.string().max(5_000_000).optional(),
  filename: z.string().max(120).optional(),
});

const quoteTransitionRequestSchema = z.object({
  quote: z.object({
    id: z.string(),
    quoteNumber: z.string(),
    clientId: z.string(),
    clientName: z.string(),
    issueDate: z.string(),
    expirationDate: z.string(),
    status: z.enum(['UNACCEPTED', 'ACCEPTED']),
    subtotalCents: z.number().int(),
    discountCents: z.number().int(),
    taxRateBps: z.number().int(),
    taxCents: z.number().int(),
    totalCents: z.number().int(),
    lineItemCount: z.number().int(),
    lineItems: z.array(z.any()).default([]),
    notes: z.string(),
    acceptedAt: z.string(),
    acceptedByUserId: z.string(),
    ownerId: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  targetStatus: z.enum(['UNACCEPTED', 'ACCEPTED']),
  actor: z.object({
    uid: z.string().min(1),
    email: z.string().email(),
    role: z.enum(['ADMIN', 'STANDARD_USER']),
  }),
  reason: z.string().max(500).optional(),
});

async function startServer() {
  const app = express();
  const emailService = createEmailService();

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, emailProvider: emailService.name });
  });

  app.post('/api/email/send', async (req, res) => {
    const parsed = sendEmailRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid email payload',
        details: parsed.error.flatten(),
      });
    }

    try {
      const { to, subject, message, pdfBase64, filename, documentNumber } = parsed.data;
      const result = await emailService.sendEmail({
        to,
        subject,
        text: message,
        attachment: pdfBase64
          ? {
              filename: filename || `${documentNumber}.pdf`,
              contentBase64: pdfBase64,
              contentType: 'application/pdf',
            }
          : undefined,
      });
      return res.json(result);
    } catch (error) {
      console.error('Email dispatch failed:', error);
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to send email',
      });
    }
  });

  app.post('/api/quotes/validate-transition', (req, res) => {
    const parsed = quoteTransitionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid transition request',
        details: parsed.error.flatten(),
      });
    }

    try {
      const plan = planQuoteStatusTransition(
        parsed.data.quote as any,
        parsed.data.targetStatus,
        parsed.data.actor,
        parsed.data.reason || ''
      );
      return res.json(plan);
    } catch (error) {
      if (error instanceof QuoteLockViolationError) {
        return res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
      }
      return res.status(500).json({ error: 'Unexpected validation failure' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || '3000');
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
