import {
  CamelCasePlugin,
  CompiledQuery,
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from 'kysely';
import { WorkspaceRepo } from './workspace.repo';

describe('WorkspaceRepo active member counts', () => {
  function setup() {
    const queries: CompiledQuery[] = [];
    const driver = new DummyDriver();
    driver.acquireConnection = async () =>
      ({
        executeQuery: async () => ({ rows: [{ count: '3' }] }),
        streamQuery: async function* () {},
      }) as any;
    const db = new Kysely<any>({
      dialect: {
        createAdapter: () => new PostgresAdapter(),
        createDriver: () => driver,
        createIntrospector: (kysely) => new PostgresIntrospector(kysely),
        createQueryCompiler: () => new PostgresQueryCompiler(),
      },
      plugins: [new CamelCasePlugin()],
      log: (event) => {
        if (event.level === 'query') queries.push(event.query);
      },
    });
    const repo = new WorkspaceRepo(db as any);
    return { repo, queries };
  }

  it('counts active members in SQL without loading the users', async () => {
    const { repo, queries } = setup();
    await expect(repo.getActiveUserCount('ws')).resolves.toBe(3);
    expect(queries[0].sql).toContain('count(*)');
    expect(queries[0].sql).toContain('"deleted_at" is null');
    expect(queries[0].sql).toContain('"deactivated_at" is null');
    expect(queries[0].parameters).toEqual(['ws']);
  });
});
