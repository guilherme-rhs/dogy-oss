import { Injectable } from '@nestjs/common';
import { EnvironmentService } from './environment.service';

// O Dogy roda em um único endereço: todo link sai de APP_URL.
@Injectable()
export class DomainService {
  constructor(private environmentService: EnvironmentService) {}

  getUrl(): string {
    return this.environmentService.getAppUrl();
  }
}
