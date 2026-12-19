import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';
import { JwtType } from '../dto/jwt-payload';

const USER = { id: 'user_1', deactivatedAt: null, deletedAt: null } as any;

function createService() {
  const jwtService = new JwtService({
    secret: 'test-secret',
    signOptions: { expiresIn: '90d', issuer: 'Dogy' },
  });

  return { service: new TokenService(jwtService, {} as any), jwtService };
}

describe('TokenService.generateCollabToken', () => {
  it('carries the login session id', async () => {
    const { service, jwtService } = createService();

    const token = await service.generateCollabToken(USER, 'ws_1', 'session_1');

    const { sub, workspaceId, type, sessionId, iat, exp } =
      jwtService.decode(token);
    expect({ sub, workspaceId, type, sessionId }).toEqual({
      sub: 'user_1',
      workspaceId: 'ws_1',
      type: JwtType.COLLAB,
      sessionId: 'session_1',
    });
    expect(exp - iat).toBe(24 * 60 * 60);
  });
});
