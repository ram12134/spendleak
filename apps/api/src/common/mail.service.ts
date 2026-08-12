import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  get configured() {
    return !!this.transporter;
  }

  onModuleInit() {
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    if (!user || !pass) {
      this.logger.warn('SMTP_USER/SMTP_PASS not set — OTP codes will be logged (and returned in non-prod).');
      return;
    }
    this.transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user, pass },
    });
  }

  async sendSignupOtp(to: string, code: string) {
    const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@spendleak.app';
    const subject = 'Your SpendLeak verification code';
    const text = `Your SpendLeak verification code is ${code}.\n\nIt expires in 10 minutes. If you did not sign up, ignore this email.`;
    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px">Verify your email</h2>
        <p style="margin:0 0 16px;color:#475569">Use this code to finish creating your SpendLeak account:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:0.2em;margin:0 0 16px">${code}</p>
        <p style="margin:0;color:#64748b;font-size:13px">Expires in 10 minutes. If you did not sign up, you can ignore this email.</p>
      </div>`;

    if (!this.transporter) {
      this.logger.warn(`OTP for ${to}: ${code}`);
      return { delivered: false };
    }

    await this.transporter.sendMail({ from, to, subject, text, html });
    return { delivered: true };
  }
}
