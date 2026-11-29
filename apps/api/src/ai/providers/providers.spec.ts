/**
 * Conferem a requisição que cada SDK monta e a leitura da resposta, simulando a rede.
 * Não substituem um teste com uma chave real.
 */
import { createAiProvider } from '../create-ai-provider';

const jsonRequest = {
  system: 'regras',
  prompt: 'dados',
  schemaName: 'exemplo',
  jsonSchema: { type: 'object' },
};

function mockFetch(body: unknown, status = 200) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
}

async function sentBody(fetch: ReturnType<typeof mockFetch>) {
  const [input, init] = fetch.mock.calls[0]!;
  const request = new Request(input, init);
  return { url: request.url, body: (await request.json()) as Record<string, unknown> };
}

const env = {
  OPENAI_API_KEY: 'test-key',
  GEMINI_API_KEY: 'test-key',
  AI_TEXT_MODEL: undefined,
  AI_EMBEDDING_MODEL: undefined,
};

afterEach(() => jest.restoreAllMocks());

describe('OpenAiProvider', () => {
  const create = () => createAiProvider({ ...env, AI_PROVIDER: 'openai' });

  it('pede saída estruturada e não deixa a requisição armazenada', async () => {
    const fetch = mockFetch({
      object: 'response',
      output: [
        {
          type: 'message',
          content: [{ type: 'output_text', text: '{"a":1}', annotations: [] }],
        },
      ],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    await expect(create().generateJson(jsonRequest)).resolves.toEqual({
      text: '{"a":1}',
      usage: { inputTokens: 10, outputTokens: 5 },
    });
    const { url, body } = await sentBody(fetch);
    expect(url).toContain('/responses');
    expect(body).toMatchObject({
      instructions: 'regras',
      input: 'dados',
      store: false,
      text: { format: { type: 'json_schema', strict: true, name: 'exemplo' } },
    });
  });

  it('pede embeddings na dimensão do banco', async () => {
    const fetch = mockFetch({
      data: [{ embedding: [0.5, 0.5] }],
      usage: { prompt_tokens: 7 },
    });

    await expect(create().embed('texto')).resolves.toEqual({
      vector: [0.5, 0.5],
      usage: { inputTokens: 7, outputTokens: 0 },
    });
    expect((await sentBody(fetch)).body).toMatchObject({ dimensions: 1536 });
  });

  it('não tenta de novo por conta própria e informa o status', async () => {
    const fetch = mockFetch({ error: { message: 'limite' } }, 429);

    await expect(create().generateJson(jsonRequest)).rejects.toMatchObject({ status: 429 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('GeminiProvider', () => {
  const create = () => createAiProvider({ ...env, AI_PROVIDER: 'gemini' });

  it('pede JSON conforme o schema e soma os tokens de raciocínio', async () => {
    const fetch = mockFetch({
      candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 3 },
    });

    await expect(create().generateJson(jsonRequest)).resolves.toEqual({
      text: '{"a":1}',
      usage: { inputTokens: 10, outputTokens: 8 },
    });
    const { url, body } = await sentBody(fetch);
    expect(url).toContain(':generateContent');
    expect(body).toMatchObject({
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: { type: 'object' },
      },
    });
  });

  it('estima os tokens do embedding, que a API não informa', async () => {
    const fetch = mockFetch({ embeddings: [{ values: [0.5] }] });

    await expect(create().embed('12345678')).resolves.toEqual({
      vector: [0.5],
      usage: { inputTokens: 2, outputTokens: 0 },
    });
    expect(JSON.stringify((await sentBody(fetch)).body)).toContain('"outputDimensionality":1536');
  });
});
