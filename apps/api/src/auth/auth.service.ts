import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MailService } from '../common/mail.service';
import { KeysService } from './keys.service';
import * as argon2 from 'argon2';
import { createHash, randomInt } from 'crypto';

/**
 * Redis-versioned auth (STUDIO-259 pattern):
 * - pv:user:{userId}          -> global permission version, embedded in JWT as `pv`.
 * - pv:ws:{workspaceId}:{uid} -> per-workspace role version, checked by WorkspaceGuard.
 *
 * Signup OTP:
 * - otp:signup:{email} stores pending signup (password hash + otp hash + name)
 * - otp:rl:{email} rate-limits resends
 */
@Injectable()
export class AuthService {
  private readonly otpTtlSec = 600;
  private readonly resendCooldownSec = 60;
  private readonly maxAttempts = 5;

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private keys: KeysService,
    private mail: MailService,
  ) {}

  async sendSignupOtp(emailRaw: string, name: string, password: string) {
    const email = this.normalizeEmail(emailRaw);
    this.assertName(name);
    this.assertPassword(password);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');

    const rlKey = `otp:rl:${email}`;
    if (await this.redis.get(rlKey)) {
      throw new HttpException('Wait a minute before requesting another code', HttpStatus.TOO_MANY_REQUESTS);
    }

    const code = String(randomInt(100000, 999999));
    const payload = JSON.stringify({
      name: name.trim(),
      passwordHash: await argon2.hash(password),
      otpHash: this.hashOtp(email, code),
      attempts: 0,
    });

    await this.redis.set(`otp:signup:${email}`, payload, 'EX', this.otpTtlSec);
    await this.redis.set(rlKey, '1', 'EX', this.resendCooldownSec);

    const { delivered } = await this.mail.sendSignupOtp(email, code);
    if (!delivered) {
      // Keep pending OTP in Redis so a successful resend can still verify,
      // but never expose the code to the client.
      throw new BadRequestException(
        'Could not send verification email. Check the address and try again in a minute.',
      );
    }

    return {
      ok: true,
      email,
      expiresInSec: this.otpTtlSec,
      delivered: true,
    };
  }

  async verifySignupOtp(emailRaw: string, codeRaw: string) {
    const email = this.normalizeEmail(emailRaw);
    const code = String(codeRaw || '').trim();
    if (!/^\d{6}$/.test(code)) throw new BadRequestException('Enter the 6-digit code from your email');

    const key = `otp:signup:${email}`;
    const raw = await this.redis.get(key);
    if (!raw) throw new BadRequestException('Code expired or not requested. Request a new one.');

    let pending: { name: string; passwordHash: string; otpHash: string; attempts: number };
    try {
      pending = JSON.parse(raw);
    } catch {
      await this.redis.del(key);
      throw new BadRequestException('Invalid signup session. Request a new code.');
    }

    if (pending.attempts >= this.maxAttempts) {
      await this.redis.del(key);
      throw new HttpException('Too many attempts. Request a new code.', HttpStatus.TOO_MANY_REQUESTS);
    }

    if (pending.otpHash !== this.hashOtp(email, code)) {
      pending.attempts += 1;
      const ttl = await this.redis.ttl(key);
      await this.redis.set(key, JSON.stringify(pending), 'EX', ttl > 0 ? ttl : this.otpTtlSec);
      throw new UnauthorizedException('Invalid verification code');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      await this.redis.del(key);
      throw new ConflictException('Email already registered');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        name: pending.name,
        passwordHash: pending.passwordHash,
      },
    });

    await this.redis.del(key);
    await this.redis.del(`otp:rl:${email}`);
    return this.issue(user.id, user.email);
  }

  /** Back-compat alias: starts OTP signup (does not create user yet). */
  async signup(email: string, name: string, password: string) {
    return this.sendSignupOtp(email, name, password);
  }

  async login(emailRaw: string, password: string) {
    const email = this.normalizeEmail(emailRaw);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.issue(user.id, user.email);
  }

  private async issue(userId: string, email: string) {
    const pv = Number((await this.redis.get(`pv:user:${userId}`)) || 0);
    const dbUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isSuperAdmin: true, name: true },
    });
    const primaryAdmin = (process.env.PRIMARY_SUPER_ADMIN_EMAIL || 'kuchiyaram03@gmail.com').toLowerCase();
    let isSuperAdmin = Boolean(dbUser?.isSuperAdmin || email === primaryAdmin);
    if (email === primaryAdmin && !dbUser?.isSuperAdmin) {
      await this.prisma.user.update({ where: { id: userId }, data: { isSuperAdmin: true } });
      isSuperAdmin = true;
    }
    const token = await this.keys.sign({ sub: userId, email, pv, isSuperAdmin });
    return { token, user: { id: userId, email, name: dbUser?.name, isSuperAdmin } };
  }

  async sendForgotPasswordOtp(emailRaw: string) {
    const email = this.normalizeEmail(emailRaw);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('No account found with this email address.');

    const rlKey = `otp:rl:reset:${email}`;
    if (await this.redis.get(rlKey)) {
      throw new HttpException('Wait a minute before requesting another reset code', HttpStatus.TOO_MANY_REQUESTS);
    }

    const code = String(randomInt(100000, 999999));
    const payload = JSON.stringify({
      otpHash: this.hashOtp(email, code),
      attempts: 0,
    });

    const resetKey = `otp:reset:${email}`;
    await this.redis.set(resetKey, payload, 'EX', this.otpTtlSec);
    await this.redis.set(rlKey, '1', 'EX', this.resendCooldownSec);

    const { delivered } = await this.mail.sendPasswordResetOtp(email, code);
    if (!delivered) {
      throw new BadRequestException('Could not send reset email. Please try again in a minute.');
    }

    return { ok: true, email, expiresInSec: this.otpTtlSec };
  }

  async resetPasswordWithOtp(emailRaw: string, codeRaw: string, newPasswordRaw: string) {
    const email = this.normalizeEmail(emailRaw);
    this.assertPassword(newPasswordRaw);

    const code = String(codeRaw || '').trim();
    if (!/^\d{6}$/.test(code)) throw new BadRequestException('Enter the 6-digit code from your email');

    const resetKey = `otp:reset:${email}`;
    const raw = await this.redis.get(resetKey);
    if (!raw) throw new BadRequestException('Reset code expired or not requested. Please request a new code.');

    let pending: { otpHash: string; attempts: number };
    try {
      pending = JSON.parse(raw);
    } catch {
      await this.redis.del(resetKey);
      throw new BadRequestException('Invalid reset session. Please request a new code.');
    }

    if (pending.attempts >= this.maxAttempts) {
      await this.redis.del(resetKey);
      throw new HttpException('Too many attempts. Please request a new code.', HttpStatus.TOO_MANY_REQUESTS);
    }

    if (pending.otpHash !== this.hashOtp(email, code)) {
      pending.attempts += 1;
      const ttl = await this.redis.ttl(resetKey);
      await this.redis.set(resetKey, JSON.stringify(pending), 'EX', ttl > 0 ? ttl : this.otpTtlSec);
      throw new UnauthorizedException('Invalid verification code');
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('User not found');

    const passwordHash = await argon2.hash(newPasswordRaw);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await this.redis.del(resetKey);
    await this.redis.del(`otp:rl:reset:${email}`);
    await this.bumpUserVersion(user.id);

    return this.issue(user.id, user.email);
  }

  async bumpUserVersion(userId: string) {
    await this.redis.incr(`pv:user:${userId}`);
  }

  async checkVersion(userId: string, pv: number): Promise<boolean> {
    const current = Number((await this.redis.get(`pv:user:${userId}`)) || 0);
    return current === pv;
  }

  private normalizeEmail(email: string) {
    const e = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new BadRequestException('Valid email required');
    return e;
  }

  private assertName(name: string) {
    if (!String(name || '').trim()) throw new BadRequestException('Name required');
  }

  private assertPassword(password: string) {
    if (String(password || '').length < 8) throw new BadRequestException('Password must be at least 8 characters');
  }

  private hashOtp(email: string, code: string) {
    return createHash('sha256')
      .update(`${email}:${code}:${process.env.JWT_ISSUER || 'spendleak-auth'}`)
      .digest('hex');
  }
}
