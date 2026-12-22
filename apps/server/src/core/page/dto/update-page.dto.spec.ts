import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdatePageDto } from './update-page.dto';

describe('UpdatePageDto', () => {
  it.each(['orange', '#12aB09', '#000000', null])(
    'accepts color %s',
    async (color) => {
      const dto = plainToInstance(UpdatePageDto, { pageId: 'page', color });
      expect(
        (await validate(dto)).filter((e) => e.property === 'color'),
      ).toEqual([]);
    },
  );

  it.each(['#fff', '#00112233', '#g01122', '#001122\n', 'rgb(1 2 3)', 123])(
    'rejects invalid color %s',
    async (color) => {
      const dto = plainToInstance(UpdatePageDto, { pageId: 'page', color });
      expect((await validate(dto)).some((e) => e.property === 'color')).toBe(
        true,
      );
    },
  );

  it('defaults format to json when content is sent without one', async () => {
    const dto = plainToInstance(UpdatePageDto, {
      pageId: '0199f2a4-8c1e-7b3a-9d4e-2f6a8b1c3d5e',
      content: { type: 'doc', content: [] },
      operation: 'replace',
    });
    const errors = await validate(dto);

    expect(errors.flatMap((e) => Object.keys(e.constraints ?? {}))).toEqual([]);
    expect(dto.format).toBe('json');
  });
});
