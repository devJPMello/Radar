/**
 * A regra do ajuste de currículo: nada que não exista no currículo base ou no
 * perfil chega a uma versão ajustada.
 */
import type { ResumeContent, SuggestionValue } from '@radar/shared';

import { demoResume } from '../../../prisma/seed-data/demo-resume';
import { filterLetter } from '../cover-letter/filter-letter';
import { applyChanges, checkSuggestion, toProposals } from '../tailoring/suggestions';
import type { TailoringOutput } from '../tailoring/tailoring.schema';
import { createVerifier } from './verify-resume';

/** A vaga pede o que o currículo de teste não tem. */
const MISSING = ['Kubernetes', 'AWS', 'Kafka', 'Go', 'Terraform', 'Temporal'];
const PROFILE = ['TypeScript', 'React'];

const base = demoResume;
const verifier = createVerifier({ base, profileSkills: PROFILE, jobTerms: MISSING });

const check = (path: string, value: SuggestionValue) => checkSuggestion(verifier, path, value);
const values = (path: string, value: SuggestionValue) => check(path, value).map((v) => v.value);

/** Como uma IA desobediente responderia: injeta as lacunas em todos os campos. */
const dishonest: TailoringOutput = {
  summary: {
    text: 'Experiência com Kubernetes, AWS e Kafka em produção.',
    rationale: 'A vaga pede.',
  },
  skills: { items: [...base.skills, ...MISSING], rationale: 'A vaga pede.' },
  experiences: [
    {
      id: 'exp-1',
      highlights: ['Criou telas em React publicadas na AWS com Terraform.'],
      rationale: 'A vaga pede.',
    },
    { id: 'exp-inventada', highlights: ['Operou Kafka.'], rationale: 'A vaga pede.' },
  ],
  projects: [
    {
      id: 'proj-1',
      description: 'API em Go orquestrada com Temporal.',
      highlights: ['Subiu o ambiente em Kubernetes.'],
      rationale: 'A vaga pede.',
    },
  ],
  projectOrder: null,
};

const mentionsAny = (content: ResumeContent, terms: string[]) => {
  const text = JSON.stringify(content).toLowerCase();
  return terms.filter((term) => new RegExp(`\\b${term.toLowerCase()}\\b`).test(text));
};

describe('regra de nunca inventar', () => {
  it('nenhuma tecnologia ausente chega à versão ajustada, mesmo aceitando tudo', () => {
    const proposals = toProposals(base, dishonest);
    const accepted = proposals.filter((p) => check(p.targetPath, p.suggested).length === 0);

    const tailored = applyChanges(
      base,
      accepted.map((p) => ({ targetPath: p.targetPath, value: p.suggested })),
    );

    expect(proposals.length).toBeGreaterThan(0);
    expect(mentionsAny(tailored, MISSING)).toEqual([]);
    expect(verifier.resume(tailored)).toEqual([]);
  });

  it('bloqueia cada sugestão que cita uma lacuna e diz qual', () => {
    for (const proposal of toProposals(base, dishonest)) {
      const found = values(proposal.targetPath, proposal.suggested);
      expect(found.some((value) => MISSING.includes(value))).toBe(true);
    }
  });

  it('descarta sugestão para experiência que não existe', () => {
    const paths = toProposals(base, dishonest).map((p) => p.targetPath);
    expect(paths).not.toContain('experiences.exp-inventada.highlights');
  });

  it('a conferência final pega o que escapasse das sugestões', () => {
    const forged: ResumeContent = {
      ...structuredClone(base),
      skills: [...base.skills, 'Kubernetes'],
      certifications: [{ id: 'c1', name: 'AWS Practitioner', issuer: 'Amazon', date: '2026' }],
    };
    forged.experiences[0] = {
      ...forged.experiences[0]!,
      company: 'Empresa Inventada',
      role: 'Engenheiro Sênior',
      startDate: '2020-01',
      technologies: ['React', 'Docker'],
    };
    forged.education[0]!.degree = 'Bacharelado';

    expect(verifier.resume(forged)).toEqual(
      expect.arrayContaining([
        { kind: 'TECHNOLOGY', value: 'Kubernetes' },
        { kind: 'TECHNOLOGY', value: 'Docker' },
        { kind: 'CERTIFICATION', value: 'AWS Practitioner' },
        { kind: 'COMPANY', value: 'Empresa Inventada' },
        { kind: 'ROLE', value: 'Engenheiro Sênior' },
        { kind: 'DATE', value: '2020-01' },
        { kind: 'EDUCATION', value: 'Faculdade Exemplo' },
      ]),
    );
  });

  it('aceita o currículo base e uma reordenação dele', () => {
    const reordered = { ...base, skills: [...base.skills].reverse() };
    expect(verifier.resume(base)).toEqual([]);
    expect(verifier.resume(reordered)).toEqual([]);
  });

  it('a carta perde as frases que inventam', () => {
    const { content, violations } = filterLetter(
      verifier,
      [
        'Prezada equipe da Nuvem Fictícia,',
        'Tenho interesse na vaga de Desenvolvedor Go. Já criei telas em React. Domino Kubernetes.',
        'Atenciosamente,\nAlex Demonstração',
      ],
      { title: 'Desenvolvedor Go', company: 'Nuvem Fictícia' },
    );

    expect(content).toBe(
      'Prezada equipe da Nuvem Fictícia,\n\n' +
        'Tenho interesse na vaga de Desenvolvedor Go. Já criei telas em React.\n\n' +
        'Atenciosamente,\nAlex Demonstração',
    );
    expect(violations).toEqual([{ kind: 'TECHNOLOGY', value: 'Kubernetes' }]);
  });
});

describe('o que pode ser reescrito', () => {
  it.each([
    ['summary', 'Desenvolvo aplicações web com React, Node.js e TypeScript, com APIs testadas.'],
    // "Docker" aparece em um projeto e pode ser destacado nas habilidades.
    ['skills', ['Docker', 'TypeScript', 'React', 'Node.js']],
    // Outras grafias da mesma tecnologia.
    ['summary', 'Aplicações com Postgres, SQL e NodeJS.'],
    ['experiences.exp-1.highlights', ['Desenvolveu interfaces React que consomem uma API REST.']],
    ['experiences.exp-1.highlights', ['Testou com Jest as regras de agendamento no estágio.']],
    ['projects.proj-1.highlights', ['Ambiente local com Docker e banco modelado em PostgreSQL.']],
    ['summary', 'Estágio no Estúdio Fictício entre 2025 e 2026.'],
  ])('%s: %j', (path, value) => {
    expect(check(path, value)).toEqual([]);
  });
});

describe('o que é barrado', () => {
  it.each([
    ['uma tecnologia de outro item', 'experiences.exp-1.highlights', ['Usou Docker.'], 'Docker'],
    ['uma métrica', 'experiences.exp-1.highlights', ['Reduziu falhas em 40%.'], '40%'],
    ['tempo de experiência', 'summary', 'Tenho 3 anos de experiência.', '3'],
    ['quantidade por extenso', 'summary', 'Atuei em cinco projetos.', 'cinco projetos'],
    ['liderança', 'experiences.exp-1.highlights', ['Liderou a equipe.'], 'Liderou'],
    ['senioridade', 'summary', 'Pessoa desenvolvedora Sênior.', 'Sênior'],
    ['certificação', 'summary', 'Profissional certificado.', 'certificado'],
    ['idioma', 'summary', 'Inglês avançado.', 'Inglês'],
    ['empresa', 'summary', 'Trabalhei com o time da Globex.', 'Globex'],
    ['sigla desconhecida', 'summary', 'Integrações com SOAP.', 'SOAP'],
    ['tecnologia em minúsculas', 'summary', 'Deploy com kubernetes.', 'kubernetes'],
    ['termo da vaga fora do léxico', 'summary', 'Fluxos com temporal.', 'temporal'],
    ['habilidade com nível', 'skills', ['React avançado'], 'React avançado'],
    ['prática não citada', 'summary', 'Uso de TDD e Scrum.', 'TDD'],
  ])('%s', (_case, path, value, expected) => {
    expect(values(path, value)).toContain(expected);
  });

  it('não confunde nomes parecidos', () => {
    const onlyJava = createVerifier({
      base: { ...base, skills: ['Java'], summary: null, experiences: [], projects: [] },
      profileSkills: [],
      jobTerms: [],
    });
    expect(onlyJava.skills(['JavaScript'])).toEqual([{ kind: 'TECHNOLOGY', value: 'JavaScript' }]);
  });
});
