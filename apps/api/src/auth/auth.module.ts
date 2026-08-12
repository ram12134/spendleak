import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { KeysService } from './keys.service';
import { JwtAuthGuard, WorkspaceGuard } from './guards';

@Module({
  controllers: [AuthController],
  providers: [AuthService, KeysService, JwtAuthGuard, WorkspaceGuard],
  exports: [AuthService, KeysService, JwtAuthGuard, WorkspaceGuard],
})
export class AuthModule {}
