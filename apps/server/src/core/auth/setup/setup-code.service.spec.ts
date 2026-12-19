import { SetupCodeService } from './setup-code.service';

function setup({ workspaces = 0, secret = 's'.repeat(32) } = {}) {
  return new SetupCodeService(
    { count: async () => workspaces } as any,
    {
      getAppSecret: () => secret,
      getAppUrl: () => 'https://dogy.example',
    } as any,
  );
}

describe('SetupCodeService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps the same code after a restart and another one per installation', () => {
    expect(setup().code()).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-Z]{4}$/);
    expect(setup().code()).toBe(setup().code());
    expect(setup().code()).not.toBe(setup({ secret: 'x'.repeat(32) }).code());
  });

  it('accepts the code in any case, with or without dashes', () => {
    const service = setup();
    expect(() => service.check(service.code())).not.toThrow();
    expect(() =>
      service.check(` ${service.code().toLowerCase().replaceAll('-', ' ')} `),
    ).not.toThrow();
  });

  it.each(['', 'AAAA-AAAA-AAAA-AAAA', 'ação'])('refuses %j', (typed) => {
    expect(() => setup().check(typed)).toThrow('Wrong installation code');
  });

  it('shows the code in the terminal only while there is no account', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation();
    await setup({ workspaces: 1 }).onApplicationBootstrap();
    expect(log).not.toHaveBeenCalled();
    const service = setup();
    await service.onApplicationBootstrap();
    expect(log).toHaveBeenCalledWith(
      `DOGY_SETUP_URL=https://dogy.example/setup/register#code=${service.code()}`,
    );
  });
});
