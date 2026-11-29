/**
 * Respostas de IA fictícias para a conta de demonstração. Passam pela mesma
 * verificação das respostas reais, e duas inventam de propósito, para a
 * demonstração mostrar o bloqueio.
 */
import type { ResumeAnalysisOutput } from '../../src/resumes/analysis/resume-analysis.schema';
import type { TailoringOutput } from '../../src/resumes/tailoring/tailoring.schema';

export interface DemoRound {
  /** Identificador da vaga em `demo-jobs.ts`. */
  job: string;
  analysis: ResumeAnalysisOutput;
  tailoring: TailoringOutput;
}

/** Ajuste aberto, esperando as decisões de quem explora a demonstração. */
export const openRound: DemoRound = {
  job: 'backend-junior',
  analysis: {
    score: 58,
    met: [
      {
        requirement: 'APIs em Node.js',
        evidence: 'API para empréstimo de livros, com autenticação e relatórios.',
      },
      { requirement: 'SQL', evidence: 'Modelou o banco em PostgreSQL.' },
    ],
    weaklyShown: [
      {
        requirement: 'Docker',
        evidence: 'Subiu o ambiente local com Docker Compose.',
        advice: 'Docker aparece só em um projeto. Cite-o também nas habilidades.',
      },
    ],
    missing: ['Redis', 'AWS'],
    missingKeywords: ['Redis', 'AWS'],
    suggestions: [
      { section: 'SUMMARY', text: 'Comece pelo back-end: Node.js e PostgreSQL.' },
      { section: 'SKILLS', text: 'Inclua Docker, que você usou em um projeto.' },
      { section: 'PROJECTS', text: 'Diga que o Controle de Biblioteca é uma API em Node.js.' },
    ],
  },
  tailoring: {
    summary: {
      text:
        'Desenvolvimento de APIs com Node.js, TypeScript e PostgreSQL, e de interfaces ' +
        'web com React. Interesse em APIs bem testadas.',
      rationale: 'A vaga é de back-end, então o resumo começa por ele.',
    },
    skills: {
      items: [
        'Node.js',
        'PostgreSQL',
        'TypeScript',
        'JavaScript',
        'Docker',
        'Git',
        'Jest',
        'React',
      ],
      rationale: 'Back-end primeiro, e Docker aparece onde um filtro automático procura.',
    },
    experiences: [
      {
        id: 'exp-1',
        highlights: [
          'Criou telas em React consumindo uma API REST.',
          'Escreveu testes com Jest e publicou o sistema na AWS, com cache em Redis.',
        ],
        rationale: 'Aproxima a experiência do que a vaga pede.',
      },
    ],
    projects: [
      {
        id: 'proj-1',
        description: 'API em Node.js para empréstimo de livros, com autenticação e relatórios.',
        highlights: [
          'Modelou o banco de dados em PostgreSQL.',
          'Configurou o ambiente local com Docker Compose.',
        ],
        rationale: 'Deixa claro que o projeto prova a experiência com APIs.',
      },
    ],
    projectOrder: null,
  },
};

/** Ajuste já salvo, com a nota antes e depois. */
export const savedRound: DemoRound & {
  accepted: string[];
  scoreAfter: number;
  letter: string[];
} = {
  job: 'frontend-junior',
  analysis: {
    score: 68,
    met: [
      { requirement: 'React', evidence: 'Criou telas em React consumindo uma API REST.' },
      {
        requirement: 'Testes com Jest',
        evidence: 'Escreveu testes com Jest para as regras de agendamento.',
      },
    ],
    weaklyShown: [
      {
        requirement: 'Acessibilidade',
        evidence: 'Interesse em APIs bem testadas e interfaces acessíveis.',
        advice: 'Traga as interfaces acessíveis para o começo do resumo.',
      },
    ],
    missing: [],
    missingKeywords: ['Front-end'],
    suggestions: [{ section: 'SUMMARY', text: 'Apresente-se pelo front-end.' }],
  },
  tailoring: {
    summary: {
      text:
        'Desenvolvimento front-end com React e TypeScript, com interfaces acessíveis ' +
        'e testes com Jest.',
      rationale: 'Destaca o que a vaga pede.',
    },
    skills: {
      items: ['React', 'TypeScript', 'Jest', 'Git', 'JavaScript', 'Node.js', 'PostgreSQL'],
      rationale: 'As tecnologias da vaga vêm primeiro.',
    },
    experiences: [
      {
        id: 'exp-1',
        highlights: [
          'Desenvolveu interfaces em React que consomem uma API REST.',
          'Testou com Jest as regras de agendamento.',
        ],
        rationale: 'Redação mais direta.',
      },
    ],
    projects: [],
    projectOrder: null,
  },
  accepted: ['summary', 'skills'],
  scoreAfter: 84,
  letter: [
    'Prezada equipe da Nuvem Fictícia,',
    'Tenho interesse na vaga de Desenvolvedor Front-end Júnior. No estágio, criei telas em ' +
      'React e escrevi testes com Jest. Também opero clusters Kubernetes.',
    'Fico à disposição para conversar.',
    'Atenciosamente,\nAlex Demonstração',
  ],
};
