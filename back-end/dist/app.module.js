var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { ContractExceptionFilter, loginValidationException, } from './http/contract-exception.filter.js';
import { LoginSessionInterceptor } from './session/login-session.interceptor.js';
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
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
            { provide: APP_INTERCEPTOR, useClass: LoginSessionInterceptor },
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map