import { ValidationPipe } from '@nestjs/common';
import {
  CreateItemDto,
  MoveItemDto,
  TaskFromExcerptDto,
  UpdateItemDto,
} from './dogy.dto';

const id = '0197c0de-0000-7000-8000-000000000001';
const pipe = new ValidationPipe({
  whitelist: true,
  stopAtFirstError: true,
  transform: true,
});

describe('tasks with the old plannedDate', () => {
  const bodies = [
    [CreateItemDto, { spaceId: id, title: 'Pão' }],
    [UpdateItemDto, { id, title: 'Pão' }],
    [MoveItemDto, { id, status: 'a_fazer', position: 1 }],
    [TaskFromExcerptDto, { meetingId: id, title: 'Pão', segmentIds: [id] }],
  ] as const;

  it.each(bodies)(
    '%p refuses it and names startDate',
    async (metatype, body) => {
      for (const plannedDate of ['2027-01-05', null, '']) {
        const error = await pipe
          .transform({ ...body, plannedDate }, { type: 'body', metatype })
          .catch((err) => err);
        expect(error.getStatus?.()).toBe(400);
        expect(error.getResponse().message).toEqual([
          expect.stringMatching(/plannedDate não existe mais.*Use startDate/),
        ]);
      }
    },
  );

  it.each(bodies)('%p takes the planned start', async (metatype, body) => {
    const dto = await pipe.transform(
      { ...body, startDate: '2027-01-05' },
      { type: 'body', metatype },
    );
    expect(dto).toMatchObject({ ...body, startDate: '2027-01-05' });
    expect(dto).not.toHaveProperty('plannedDate');
  });
});
