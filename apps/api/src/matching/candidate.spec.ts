import { demoResume } from '../../prisma/seed-data/demo-resume';
import { preferencesFixture } from '../../test/fixtures/analysis';
import { NO_PREFERENCES, toCandidate } from './candidate';

describe('toCandidate', () => {
  it('soma as tecnologias do currículo e das preferências, sem repetir', () => {
    const { skills } = toCandidate(preferencesFixture({ stack: ['react', 'Vue'] }), demoResume);

    // "Docker" só aparece num projeto do currículo, e conta.
    expect(skills).toEqual(expect.arrayContaining(['Docker', 'React', 'Vue']));
    expect(skills.filter((skill) => skill.toLowerCase() === 'react')).toHaveLength(1);
  });

  it('não filtra nada para quem não salvou preferências', () => {
    expect(toCandidate(null, null)).toEqual({ preferences: NO_PREFERENCES, skills: [] });
    expect(NO_PREFERENCES.acceptsEnglish).toBe(true);
  });
});
