import {
  ForbiddenException,
  Injectable,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { WorkspaceRepo } from '@dogy/db/repos/workspace/workspace.repo';
import { EnvironmentService } from '../../../integrations/environment/environment.service';

// No I, L, O or U, so that nobody mixes them up with digits or other letters.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Who opens a new installation first would own it. Only who sees the terminal
 * of the server knows this code, so only they can create the first account.
 * It comes from APP_SECRET: nothing to store, and a restart keeps it.
 */
@Injectable()
export class SetupCodeService implements OnApplicationBootstrap {
  constructor(
    private readonly workspaceRepo: WorkspaceRepo,
    private readonly environment: EnvironmentService,
  ) {}

  async onApplicationBootstrap() {
    if ((await this.workspaceRepo.count()) > 0) return;
    const address = new URL('/setup/register', this.environment.getAppUrl());
    // The part after # stays in the browser. install.sh and install.ps1 read this line.
    address.hash = `code=${this.code()}`;
    console.log(`DOGY_SETUP_URL=${address.href}`);
  }

  check(typed: string) {
    const clean = typed.toUpperCase().replace(/[^0-9A-Z]/g, '');
    const expected = Buffer.from(this.code().replaceAll('-', ''));
    const given = Buffer.from(clean);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new ForbiddenException('Wrong installation code');
    }
  }

  code() {
    const digest = createHmac('sha256', this.environment.getAppSecret())
      .update('dogy:setup-code:v1')
      .digest();
    const letters = Array.from(
      digest.subarray(0, 16),
      (byte) => ALPHABET[byte % ALPHABET.length],
    ).join('');
    return letters.match(/.{4}/g).join('-');
  }
}
