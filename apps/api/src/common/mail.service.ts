import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

type SendResult = { delivered: boolean; provider?: string };

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private resendKey: string | null = null;
  private brevoKey: string | null = null;

  get configured() {
    return !!(this.transporter || this.resendKey || this.brevoKey);
  }

  onModuleInit() {
    this.brevoKey = process.env.BREVO_API_KEY?.trim() || null;
    this.resendKey = process.env.RESEND_API_KEY?.trim() || null;

    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user, pass },
      });
    }

    const providers = [
      this.brevoKey ? 'Brevo' : null,
      this.resendKey ? 'Resend' : null,
      this.transporter ? `SMTP:${host}` : null,
    ].filter(Boolean);
    if (!providers.length) {
      this.logger.warn('No email provider configured (BREVO_API_KEY / RESEND_API_KEY / SMTP_*)');
    } else {
      this.logger.log(`Email delivery providers: ${providers.join(' → ')}`);
    }
  }

  async sendSignupOtp(to: string, code: string): Promise<SendResult> {
    const subject = 'Your SpendLeak verification code';
    const text = `Your SpendLeak verification code is ${code}.\n\nIt expires in 10 minutes. If you did not sign up, ignore this email.`;
    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px">Verify your email</h2>
        <p style="margin:0 0 16px;color:#475569">Use this code to finish creating your SpendLeak account:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:0.2em;margin:0 0 16px">${code}</p>
        <p style="margin:0;color:#64748b;font-size:13px">Expires in 10 minutes. If you did not sign up, you can ignore this email.</p>
      </div>`;

    // Prefer Brevo (can send to any inbox on free tier after phone verify).
    if (this.brevoKey) {
      const fromEmail = process.env.BREVO_FROM_EMAIL || process.env.SMTP_USER || 'kuchiyaram03@gmail.com';
      const fromName = process.env.BREVO_FROM_NAME || 'SpendLeak';
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.brevoKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (res.ok) return { delivered: true, provider: 'brevo' };
      const body = await res.text();
      this.logger.error(`Brevo failed: ${res.status} ${body}`);
    }

    if (this.resendKey) {
      const from =
        process.env.RESEND_FROM ||
        process.env.SMTP_FROM ||
        'SpendLeak <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      });
      if (res.ok) return { delivered: true, provider: 'resend' };
      const body = await res.text();
      this.logger.error(`Resend failed: ${res.status} ${body}`);
    }

    if (this.transporter) {
      try {
        const from =
          process.env.SMTP_FROM ||
          process.env.SMTP_USER ||
          'SpendLeak <noreply@spendleak.app>';
        await this.transporter.sendMail({ from, to, subject, text, html });
        return { delivered: true, provider: 'smtp' };
      } catch (e: any) {
        this.logger.error(`SMTP failed: ${e?.message || e}`);
      }
    }

    if (process.env.NODE_ENV !== 'production') {
      this.logger.warn(`[DEV] OTP for ${to}: ${code}`);
    }
    return { delivered: false };
  }

  async sendPasswordResetOtp(to: string, code: string): Promise<SendResult> {
    const subject = 'Reset your SpendLeak password';
    const text = `Your SpendLeak password reset code is ${code}.\n\nIt expires in 10 minutes. If you did not request a password reset, ignore this email.`;
    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px">Reset your password</h2>
        <p style="margin:0 0 16px;color:#475569">Use this code to reset your SpendLeak account password:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:0.2em;margin:0 0 16px">${code}</p>
        <p style="margin:0;color:#64748b;font-size:13px">Expires in 10 minutes. If you did not request this, you can ignore this email.</p>
      </div>`;

    if (this.brevoKey) {
      const fromEmail = process.env.BREVO_FROM_EMAIL || process.env.SMTP_USER || 'kuchiyaram03@gmail.com';
      const fromName = process.env.BREVO_FROM_NAME || 'SpendLeak';
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.brevoKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (res.ok) return { delivered: true, provider: 'brevo' };
      const body = await res.text();
      this.logger.error(`Brevo failed: ${res.status} ${body}`);
    }

    if (this.resendKey) {
      const from =
        process.env.RESEND_FROM ||
        process.env.SMTP_FROM ||
        'SpendLeak <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      });
      if (res.ok) return { delivered: true, provider: 'resend' };
      const body = await res.text();
      this.logger.error(`Resend failed: ${res.status} ${body}`);
    }

    if (this.transporter) {
      try {
        const from =
          process.env.SMTP_FROM ||
          process.env.SMTP_USER ||
          'SpendLeak <noreply@spendleak.app>';
        await this.transporter.sendMail({ from, to, subject, text, html });
        return { delivered: true, provider: 'smtp' };
      } catch (e: any) {
        this.logger.error(`SMTP failed: ${e?.message || e}`);
      }
    }

    if (process.env.NODE_ENV !== 'production') {
      this.logger.warn(`[DEV] Password reset OTP for ${to}: ${code}`);
    }
    return { delivered: false };
  }
}
