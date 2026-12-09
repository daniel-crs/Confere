import { Module } from '@nestjs/common';
import { SessionGuard } from '../session/session.guard.js';
import {
  KnownPostalCodeLookup,
  PostalCodeLookup,
} from './postal-code-lookup.js';
import { PostalCodeController } from './postal-code.controller.js';
import { PostalCodeService } from './postal-code.service.js';

@Module({
  controllers: [PostalCodeController],
  providers: [
    PostalCodeService,
    SessionGuard,
    { provide: PostalCodeLookup, useClass: KnownPostalCodeLookup },
  ],
})
export class PostalCodeModule {}
