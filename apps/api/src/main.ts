import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { json } from 'express';
import * as fs from 'fs';
import * as path from 'path';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1);
  app.use(json({ limit: '64kb' }));
  app.enableCors({
    origin: (origin, cb) => cb(null, true),
    credentials: true,
  });

  const dashDist = path.join(process.cwd(), '..', 'dashboard', 'dist');
  if (fs.existsSync(dashDist)) {
    app.useStaticAssets(dashDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        } else if (filePath.includes('assets') || filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.endsWith('.svg')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });
  }

  await app.init();

  // SPA fallback after Nest routes exist; skip API paths.
  if (fs.existsSync(dashDist)) {
    const indexHtml = path.join(dashDist, 'index.html');
    const http = app.getHttpAdapter().getInstance();
    http.get('*', (req: any, res: any, next: any) => {
      if (
        req.path.startsWith('/auth') ||
        req.path.startsWith('/workspaces') ||
        req.path.startsWith('/v1') ||
        req.path.startsWith('/s/') ||
        req.path.startsWith('/.well-known') ||
        req.path.startsWith('/health')
      ) {
        return next();
      }
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        return res.sendFile(indexHtml);
      }
      return next();
    });
  }

  const port = Number(process.env.PORT || 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`SpendLeak API on :${port}`);
}
bootstrap();
