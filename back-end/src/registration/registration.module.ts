import { Module } from '@nestjs/common';
import { FilesController } from '../files/files.controller.js';
import { SessionGuard } from '../session/session.guard.js';
import { FileStore } from './file-store.js';
import { RegistrationExistsGuard } from './registration-exists.guard.js';
import { RegistrationRequiresGuard } from './registration-requires.guard.js';
import { RegistrationController } from './registration.controller.js';
import {
  RegistrationEmailSender,
  registrationEmailSenderFromProcess,
} from './registration.email-sender.js';
import { RegistrationRepository } from './registration.repository.js';
import { RegistrationService } from './registration.service.js';
import {
  RegistrationWriter,
  registrationWriterFromProcess,
} from './registration.writer.js';

@Module({
  controllers: [RegistrationController, FilesController],
  providers: [
    RegistrationService,
    RegistrationRepository,
    SessionGuard,
    RegistrationExistsGuard,
    RegistrationRequiresGuard,
    FileStore,
    {
      provide: RegistrationWriter,
      inject: [RegistrationRepository],
      useFactory: registrationWriterFromProcess,
    },
    {
      provide: RegistrationEmailSender,
      useFactory: registrationEmailSenderFromProcess,
    },
  ],
})
export class RegistrationModule {}
