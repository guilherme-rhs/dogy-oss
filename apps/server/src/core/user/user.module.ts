import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { UserRepo } from '@dogy/db/repos/user/user.repo';
import { PasswordLockService } from '../auth/services/password-lock.service';
import { UserProfileService } from './user-profile.service';

@Module({
  controllers: [UserController],
  providers: [UserService, UserProfileService, UserRepo, PasswordLockService],
  exports: [UserService, UserRepo],
})
export class UserModule {}
