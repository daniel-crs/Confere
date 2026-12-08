import { Module } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthRepository,
    {
      provide: PasswordHasher,
      useValue: new PasswordHasher({ logN: 10 }),
    },
  ],
})
export class AuthModule {}
