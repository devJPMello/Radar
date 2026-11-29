import { type Job, UnrecoverableError } from 'bullmq';

import { AiError } from '../ai/ai.errors';
import { toJobFailure } from './job-failure';

const job = (attemptsMade: number) => ({ attemptsMade, opts: { attempts: 3 } }) as Job;

describe('toJobFailure', () => {
  it('tenta de novo falhas transitórias até a última tentativa', () => {
    const cause = new AiError('AI_PROVIDER_ERROR', true, 429);

    expect(toJobFailure(cause, job(0)).willRetry).toBe(true);
    expect(toJobFailure(cause, job(2)).willRetry).toBe(false);
  });

  it('não repete falhas permanentes', () => {
    const failure = toJobFailure(new AiError('AI_INVALID_RESPONSE'), job(0));

    expect(failure).toMatchObject({ code: 'AI_INVALID_RESPONSE', willRetry: false });
    expect(failure.error).toBeInstanceOf(UnrecoverableError);
  });

  it('não repassa mensagens que podem conter dados', () => {
    const failure = toJobFailure(new Error('currículo de Maria'), job(0));

    expect(failure.code).toBe('INTERNAL_ERROR');
    expect(failure.error.message).toBe('INTERNAL_ERROR');
  });
});
