import { Injectable } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const packageJson = require('./../../../package.json');

// Só informa a versão instalada: o Dogy não consulta nenhum servidor externo.
@Injectable()
export class VersionService {
  getVersion(): { currentVersion: string } {
    return { currentVersion: packageJson?.version };
  }
}
