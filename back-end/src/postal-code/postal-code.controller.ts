import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../session/session.guard.js';
import {
  PostalCodeService,
  type PostalCodeView,
} from './postal-code.service.js';

@Controller('v1/postal-codes')
export class PostalCodeController {
  constructor(private readonly postalCodes: PostalCodeService) {}

  @Get(':postal_code')
  @UseGuards(SessionGuard)
  find(@Param('postal_code') postalCode: string): Promise<PostalCodeView> {
    return this.postalCodes.find(postalCode);
  }
}
