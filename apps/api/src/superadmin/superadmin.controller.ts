import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, SuperAdminGuard } from '../auth/guards';
import { SuperAdminService } from './superadmin.service';

@Controller('v1/superadmin')
@UseGuards(JwtAuthGuard, SuperAdminGuard)
export class SuperAdminController {
  constructor(private superAdminService: SuperAdminService) {}

  @Get('users')
  listUsers() {
    return this.superAdminService.listUsers();
  }

  @Post('grant')
  grant(@Body() b: { email: string }) {
    return this.superAdminService.grantSuperAdmin(b.email);
  }

  @Post('revoke')
  revoke(@Body() b: { email: string }) {
    return this.superAdminService.revokeSuperAdmin(b.email);
  }

  @Get('overview')
  overview() {
    return this.superAdminService.getPlatformOverview();
  }
}
