import {
  Controller,
  Get,
  Param,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { UnauthenticatedException } from '../http/contract-exception.filter.js';
import { RegistrationService } from '../registration/registration.service.js';
import { SessionGuard } from '../session/session.guard.js';

type SessionRequest = {
  sessionUserId?: string;
};

@Controller('v1/files')
export class FilesController {
  constructor(private readonly registrations: RegistrationService) {}

  @Get(':id')
  @UseGuards(SessionGuard)
  async download(
    @Req() request: SessionRequest,
    @Param('id', { schema: z.uuid() }) fileId: string,
  ): Promise<StreamableFile> {
    const file = await this.registrations.readOwnFile(
      requireSessionUserId(request),
      fileId,
    );
    return new StreamableFile(file.content, {
      type: file.mimeType,
      disposition: `attachment; filename="${file.originalFilename}"`,
      length: file.sizeBytes,
    });
  }
}

function requireSessionUserId(request: SessionRequest): string {
  if (!request.sessionUserId) {
    throw new UnauthenticatedException();
  }
  return request.sessionUserId;
}
