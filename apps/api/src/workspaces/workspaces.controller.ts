import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { WorkspacesService } from './workspaces.service';
import { JwtAuthGuard, WorkspaceGuard, RequirePermissions } from '../auth/guards';

@Controller('workspaces')
@UseGuards(JwtAuthGuard)
export class WorkspacesController {
  constructor(private ws: WorkspacesService) {}

  @Get()
  list(@Req() req: any) {
    return this.ws.listForUser(req.user.id);
  }

  @Post()
  create(@Req() req: any, @Body() b: { name: string; domain?: string; estCpcInr?: number }) {
    return this.ws.create(req.user.id, b.name, b.domain, b.estCpcInr);
  }

  @Post('accept-invite')
  accept(@Req() req: any, @Body() b: { token: string }) {
    return this.ws.acceptInvite(req.user.id, req.user.email, b.token);
  }

  @Patch(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('workspace.manage')
  update(
    @Req() req: any,
    @Param('workspaceId') id: string,
    @Body()
    b: {
      name?: string;
      domain?: string;
      estCpcInr?: number;
      autoBlockEnabled?: boolean;
      autoBlockThreshold?: number;
      googleCustomerId?: string;
      googleRefreshToken?: string;
      googleSyncActive?: boolean;
      metaPixelId?: string;
      metaAccessToken?: string;
      metaSyncActive?: boolean;
    },
  ) {
    return this.ws.update(id, req.user.id, b);
  }

  @Delete(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('workspace.manage')
  removeWorkspace(@Req() req: any, @Param('workspaceId') id: string) {
    return this.ws.removeWorkspace(id, req.user.id);
  }

  @Get(':workspaceId/members')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('workspace.read')
  members(@Param('workspaceId') id: string) {
    return this.ws.members(id);
  }

  @Post(':workspaceId/invites')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('members.invite')
  invite(@Req() req: any, @Param('workspaceId') id: string, @Body() b: { email: string; role: any }) {
    return this.ws.invite(id, req.user.id, b.email, b.role);
  }

  @Patch(':workspaceId/members/:userId/role')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('members.manage')
  changeRole(@Req() req: any, @Param('workspaceId') id: string, @Param('userId') uid: string, @Body() b: { role: any }) {
    return this.ws.changeRole(id, req.user.id, uid, b.role);
  }

  @Delete(':workspaceId/members/:userId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('members.manage')
  remove(@Req() req: any, @Param('workspaceId') id: string, @Param('userId') uid: string) {
    return this.ws.removeMember(id, req.user.id, uid);
  }

  @Get(':workspaceId/blocked-ips')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('workspace.read')
  blocked(@Param('workspaceId') id: string) {
    return this.ws.blockedIps(id);
  }

  @Post(':workspaceId/blocked-ips')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('ips.block')
  block(@Req() req: any, @Param('workspaceId') id: string, @Body() b: { ip: string; reason?: string }) {
    return this.ws.blockIp(id, req.user.id, b.ip, b.reason);
  }

  @Delete(':workspaceId/blocked-ips/:ip')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions('ips.block')
  unblock(@Req() req: any, @Param('workspaceId') id: string, @Param('ip') ip: string) {
    return this.ws.unblockIp(id, req.user.id, ip);
  }
}
