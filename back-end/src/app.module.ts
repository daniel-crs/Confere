import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import {
  ContractExceptionFilter,
  loginValidationException,
} from './http/contract-exception.filter.js';
import { PostalCodeModule } from './postal-code/postal-code.module.js';
import { RegistrationModule } from './registration/registration.module.js';
import { LoginSessionInterceptor } from './session/login-session.interceptor.js';

@Module({
  imports: [AuthModule, PostalCodeModule, RegistrationModule],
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
    { provide: APP_INTERCEPTOR, useClass: LoginSessionInterceptor },
  ],
})
export class AppModule {}
