import type { Preferences, ResumeContent } from '@radar/shared';

/**
 * Pessoa fictícia. Há uma lacuna proposital: o Docker aparece em um projeto,
 * mas não na lista de habilidades, caso que a análise de currículo deve apontar.
 */
export const demoResume: ResumeContent = {
  basics: {
    name: 'Alex Demonstração',
    headline: 'Pessoa desenvolvedora Full Stack Júnior',
    email: 'alex.demo@example.com',
    phone: null,
    location: 'Belo Horizonte, MG',
    links: [{ label: 'GitHub', url: 'https://github.com/exemplo' }],
  },
  summary:
    'Desenvolvimento de aplicações web com TypeScript, React e Node.js. ' +
    'Interesse em APIs bem testadas e interfaces acessíveis.',
  skills: ['TypeScript', 'JavaScript', 'React', 'Node.js', 'PostgreSQL', 'Git', 'Jest'],
  experiences: [
    {
      id: 'exp-1',
      company: 'Estúdio Fictício',
      role: 'Estágio em Desenvolvimento Web',
      location: 'Remoto',
      startDate: '2025-03',
      endDate: '2026-02',
      isCurrent: false,
      highlights: [
        'Criou telas em React consumindo uma API REST.',
        'Escreveu testes com Jest para as regras de agendamento.',
      ],
      technologies: ['React', 'TypeScript', 'Jest'],
    },
  ],
  projects: [
    {
      id: 'proj-1',
      name: 'Controle de Biblioteca',
      description: 'API para empréstimo de livros, com autenticação e relatórios.',
      url: 'https://github.com/exemplo/biblioteca',
      highlights: ['Modelou o banco em PostgreSQL.', 'Subiu o ambiente local com Docker Compose.'],
      technologies: ['Node.js', 'PostgreSQL', 'Docker'],
    },
  ],
  education: [
    {
      id: 'edu-1',
      institution: 'Faculdade Exemplo',
      degree: 'Tecnólogo',
      field: 'Análise e Desenvolvimento de Sistemas',
      startDate: '2024',
      endDate: '2026',
    },
  ],
  certifications: [],
  languages: [{ name: 'Português', level: 'Nativo' }],
};

export const demoPreferences: Preferences = {
  stack: ['TypeScript', 'React', 'Node.js', 'PostgreSQL'],
  levels: ['JUNIOR'],
  workModels: ['REMOTE'],
  contractTypes: ['CLT', 'PJ'],
  acceptsEnglish: false,
  minSalary: 3_500,
};
