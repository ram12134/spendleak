import { Injectable, OnModuleInit } from '@nestjs/common';
import * as jose from 'jose';
import * as fs from 'fs';
import * as path from 'path';

/**
 * EdDSA (Ed25519) signing keys. Generated on first boot, persisted to ./keys/
 * so tokens survive restarts. Public key is exposed at /.well-known/jwks.json
 * so other services can verify SpendLeak tokens offline (same pattern as the
 * Creative Studio auth server).
 */
@Injectable()
export class KeysService implements OnModuleInit {
  private privateKey!: jose.KeyLike;
  private publicJwk!: jose.JWK;
  readonly kid = 'spendleak-ed25519-1';

  async onModuleInit() {
    if (process.env.JWT_PRIVATE_JWK && process.env.JWT_PUBLIC_JWK) {
      try {
        const privJwk = JSON.parse(process.env.JWT_PRIVATE_JWK);
        this.privateKey = (await jose.importJWK(privJwk, 'EdDSA')) as jose.KeyLike;
        this.publicJwk = JSON.parse(process.env.JWT_PUBLIC_JWK);
        return;
      } catch (err: any) {
        console.warn(`Failed to parse JWT keys from environment: ${err?.message}`);
      }
    }

    const dir = path.join(process.cwd(), 'keys');
    const privPath = path.join(dir, 'ed25519.private.jwk.json');
    const pubPath = path.join(dir, 'ed25519.public.jwk.json');

    if (fs.existsSync(privPath)) {
      const privJwk = JSON.parse(fs.readFileSync(privPath, 'utf8'));
      this.privateKey = (await jose.importJWK(privJwk, 'EdDSA')) as jose.KeyLike;
      this.publicJwk = JSON.parse(fs.readFileSync(pubPath, 'utf8'));
      return;
    }

    const { publicKey, privateKey } = await jose.generateKeyPair('EdDSA', {
      crv: 'Ed25519',
      extractable: true,
    });
    this.privateKey = privateKey;
    const privJwk = await jose.exportJWK(privateKey);
    this.publicJwk = { ...(await jose.exportJWK(publicKey)), kid: this.kid, alg: 'EdDSA', use: 'sig' };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(privPath, JSON.stringify(privJwk));
    fs.writeFileSync(pubPath, JSON.stringify(this.publicJwk));
  }

  async sign(payload: jose.JWTPayload): Promise<string> {
    return new jose.SignJWT(payload)
      .setProtectedHeader({ alg: 'EdDSA', kid: this.kid })
      .setIssuer(process.env.JWT_ISSUER || 'spendleak-auth')
      .setIssuedAt()
      .setExpirationTime(`${process.env.JWT_TTL_SECONDS || 3600}s`)
      .sign(this.privateKey);
  }

  async verify(token: string): Promise<jose.JWTPayload> {
    const pub = (await jose.importJWK(this.publicJwk, 'EdDSA')) as jose.KeyLike;
    const { payload } = await jose.jwtVerify(token, pub, {
      issuer: process.env.JWT_ISSUER || 'spendleak-auth',
    });
    return payload;
  }

  jwks() {
    return { keys: [this.publicJwk] };
  }
}
