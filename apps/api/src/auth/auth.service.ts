import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { KeysService } from './keys.service';
import * as argon2 from 'argon2';

/**
 * Redis-versioned auth (STUDIO-259 pattern):
 * - pv:user:{userId}          -> global permission version, embedded in JWT as `pv`.
 * - pv:ws:{workspaceId}:{uid} -> per-workspace role version, checked by WorkspaceGuard.
 * Bumping a counter instantly invalidates cached permissions / issued tokens
 * without a token blocklist.
 */
@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private keys: KeysService,
  ) {}

  async signup(email: string, name: string, password: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');
    const user = await this.prisma.user.create({
      data: { email, name, passwordHash: await argon2.hash(password) },
    });
    return this.issue(user.id, user.email);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.issue(user.id, user.email);
  }

  private async issue(userId: string, email: string) {
    const pv = Number((await this.redis.get(`pv:user:${userId}`)) || 0);
    const token = await this.keys.sign({ sub: userId, email, pv });
    return { token, user: { id: userId, email } };
  }

  /** Global logout-everywhere / permission reset. */
  async bumpUserVersion(userId: string) {
    await this.redis.incr(`pv:user:${userId}`);
  }

  async checkVersion(userId: string, pv: number): Promise<boolean> {
    const current = Number((await this.redis.get(`pv:user:${userId}`)) || 0);
    return current === pv;
  }
}
