import { createTestApp, type TestApp } from './helpers/app';

describe('documentação', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('lista todos os endpoints', async () => {
    const { body } = await t.http().get('/docs-json').expect(200);
    const operations = Object.entries(body.paths as Record<string, object>)
      .flatMap(([path, methods]) =>
        Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
      )
      .sort();

    expect(operations).toEqual([
      'DELETE /agenda/{id}',
      'DELETE /applications/{id}',
      'DELETE /jobs/{id}/dismissed',
      'DELETE /jobs/{id}/saved',
      'GET /agenda',
      'GET /applications',
      'GET /applications/{id}',
      'GET /auth/me',
      'GET /feed',
      'GET /health',
      'GET /health/client-ip',
      'GET /insights',
      'GET /jobs',
      'GET /jobs/manual/{id}',
      'GET /jobs/sources',
      'GET /jobs/{id}',
      'GET /jobs/{id}/cover-letter',
      'GET /jobs/{id}/resume-analysis',
      'GET /jobs/{id}/tailorings',
      'GET /profile',
      'GET /resumes/base',
      'GET /resumes/uploads',
      'GET /resumes/uploads/{id}',
      'GET /resumes/versions',
      'GET /resumes/versions/{id}',
      'GET /resumes/versions/{id}/pdf',
      'GET /sources',
      'GET /sources/{id}/runs',
      'GET /tailorings/{id}',
      'PATCH /applications/{id}',
      'PATCH /sources/{id}',
      'PATCH /tailorings/{id}/suggestions/{suggestionId}',
      'POST /agenda',
      'POST /applications/{id}/follow-up',
      'POST /auth/login',
      'POST /auth/logout',
      'POST /auth/refresh',
      'POST /auth/register',
      'POST /jobs/manual',
      'POST /jobs/{id}/cover-letter',
      'POST /jobs/{id}/resume-analysis',
      'POST /jobs/{id}/tailorings',
      'POST /resumes/uploads',
      'POST /resumes/versions/{id}/confirm',
      'POST /resumes/versions/{id}/revisions',
      'POST /sources/{id}/runs',
      'POST /tailorings/{id}/save',
      'PUT /agenda/{id}',
      'PUT /applications/{id}/position',
      'PUT /jobs/{id}/applied',
      'PUT /jobs/{id}/dismissed',
      'PUT /jobs/{id}/saved',
      'PUT /profile/preferences',
      'PUT /resumes/versions/{id}',
    ]);
  });

  it('serve a interface do Swagger', async () => {
    const response = await t.http().get('/docs').expect(200);
    expect(response.text).toContain('swagger-ui');
  });
});
