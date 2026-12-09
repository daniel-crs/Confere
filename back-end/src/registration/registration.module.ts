import { Module } from '@nestjs/common';
import { SessionGuard } from '../session/session.guard.js';
import { FileStore } from './file-store.js';
import { RegistrationExistsGuard } from './registration-exists.guard.js';
import { RegistrationController } from './registration.controller.js';
import { RegistrationRepository } from './registration.repository.js';
import { RegistrationService } from './registration.service.js';
import {
  RegistrationWriter,
  registrationWriterFromProcess,
} from './registration.writer.js';

@Module({
  controllers: [RegistrationController],
  providers: [
    RegistrationService,
    RegistrationRepository,
    SessionGuard,
    RegistrationExistsGuard,
    FileStore,
    {
      provide: RegistrationWriter,
      inject: [RegistrationRepository],
      useFactory: registrationWriterFromProcess,
    },
  ],
})
export class RegistrationModule {}
