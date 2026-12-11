import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { UnauthenticatedException } from '../http/contract-exception.filter.js';
import { SessionGuard } from '../session/session.guard.js';
import { RegistrationExistsGuard } from './registration-exists.guard.js';
import { RegistrationRequiresGuard } from './registration-requires.guard.js';
import { RegistrationMultipartInterceptor } from './registration.multipart.js';
import {
  registrationSchema,
  registrationUpdateSchema,
  type RegistrationInput,
  type RegistrationUpdateInput,
} from './registration.schema.js';
import { RegistrationService } from './registration.service.js';
import type {
  EmailSendView,
  EmailSendsView,
  RegistrationView,
} from './registration.repository.js';

type SessionRequest = {
  sessionUserId?: string;
};

@Controller('v1/registrations')
export class RegistrationController {
  constructor(private readonly registrations: RegistrationService) {}

  @Get('me')
  @UseGuards(SessionGuard)
  readMine(@Req() request: SessionRequest): Promise<RegistrationView> {
    return this.registrations.readOwn(requireSessionUserId(request));
  }

  @Get('me/email-sends')
  @UseGuards(SessionGuard)
  listMineEmailSends(
    @Req() request: SessionRequest,
  ): Promise<EmailSendsView> {
    return this.registrations.listOwnEmailSends(
      requireSessionUserId(request),
    );
  }

  @Post('me/email-sends')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(SessionGuard, RegistrationRequiresGuard)
  sendMine(@Req() request: SessionRequest): Promise<EmailSendView> {
    return this.registrations.sendOwn(requireSessionUserId(request));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(SessionGuard, RegistrationExistsGuard)
  @UseInterceptors(RegistrationMultipartInterceptor)
  create(
    @Req() request: SessionRequest,
    @Body({ schema: registrationSchema }) body: RegistrationInput,
  ): Promise<RegistrationView> {
    return this.registrations.create(requireSessionUserId(request), body);
  }

  @Put('me')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, RegistrationRequiresGuard)
  @UseInterceptors(RegistrationMultipartInterceptor)
  updateMine(
    @Req() request: SessionRequest,
    @Body({ schema: registrationUpdateSchema }) body: RegistrationUpdateInput,
  ): Promise<RegistrationView> {
    return this.registrations.updateOwn(requireSessionUserId(request), body);
  }
}

function requireSessionUserId(request: SessionRequest): string {
  if (!request.sessionUserId) {
    throw new UnauthenticatedException();
  }
  return request.sessionUserId;
}
