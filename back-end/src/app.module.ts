import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import {
  ContractExceptionFilter,
  loginValidationException,
} from './http/contract-exception.filter.js';

@Module({
  imports: [AuthModule],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      useValue: new StandardSchemaValidationPipe({
        exceptionFactory: (issues) => loginValidationException(issues),
      }),
    },
    { provide: APP_FILTER, useClass: ContractExceptionFilter },
  ],
})
export class AppModule {}
