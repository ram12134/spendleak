import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private resendKey: string | null = null;

  get configured() {
    return !!(this.transporter || this.resendKey);
  }

  onModuleInit() {
    this.resendKey = process.env.RESEND_API_KEY?.trim() || null;
    if (this.resendKey) {
      this.logger.log('Email delivery: Resend');
      return;
    }

    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    if (!user || !pass) {
      this.logger.warn(
        'No RESEND_API_KEY or SMTP_USER/SMTP_PASS — OTP codes are logged and returned as preview.',
      );
      return;
    }
    this.transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user, pass },
    });
    this.logger.log(`Email delivery: SMTP ${host}`);
  }

  async sendSignupOtp(to: string, code: string) {
    const from =
      process.env.SMTP_FROM ||
      process.env.RESEND_FROM ||
      process.env.SMTP_USER ||
      'SpendLeak <onboarding@resend.dev>';
    const subject = 'Your SpendLeak verification code';
    const text = `Your SpendLeak verification code is ${code}.\n\nIt expires in 10 minutes. If you did not sign up, ignore this email.`;
    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px">Verify your email</h2>
        <p style="margin:0 0 16px;color:#475569">Use this code to finish creating your SpendLeak account:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:0.2em;margin:0 0 16px">${code}</p>
        <p style="margin:0;color:#64748b;font-size:13px">Expires in 10 minutes. If you did not sign up, you can ignore this email.</p>
      </div>`;

    if (this.resendKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      });
      if (!res.ok) {
        const body = await res.text();
        this.logger.error(`Resend failed: ${res.status} ${body}`);
        this.logger.warn(`OTP for ${to}: ${code}`);
        return { delivered: false };
      }
      return { delivered: true };
    }

    if (!this.transporter) {
      this.logger.warn(`OTP for ${to}: ${code}`);
      return { delivered: false };
    }

    try {
      await this.transporter.sendMail({ from, to, subject, text, html });
      return { delivered: true };
    } catch (e: any) {
      this.logger.error(`SMTP failed: ${e?.message || e}`);
      this.logger.warn(`OTP for ${to}: ${code}`);
      return { delivered: false };
    }
  }
}
