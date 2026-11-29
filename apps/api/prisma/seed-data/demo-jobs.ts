/**
 * Vagas fictícias já analisadas. Juntas, mostram cada alerta e cada filtro para a
 * conta de demonstração (júnior, remoto, sem inglês, a partir de R$ 3.500).
 */
import type { JobAnalysis, Salary } from '@radar/shared';

export interface DemoJob {
  id: string;
  title: string;
  company: string;
  location: string;
  publishedDaysAgo: number;
  /** O que a demonstração ilustra. */
  shows: string;
  analysis: Omit<JobAnalysis, 'titleLevel' | 'summary'> & { summary: [string, string, string] };
}

const monthly = (min: number, max: number): Salary => ({
  min,
  max,
  currency: 'BRL',
  period: 'MONTH',
});

const base = {
  realLevel: 'JUNIOR',
  minYearsExperience: 1,
  niceToHaveRequirements: [],
  contractType: 'CLT',
  workModel: 'REMOTE',
  requiresEnglish: false,
} satisfies Partial<DemoJob['analysis']>;

export const demoJobs: DemoJob[] = [
  {
    id: 'frontend-junior',
    title: 'Desenvolvedor Front-end Júnior',
    company: 'Nuvem Fictícia',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 2,
    shows: 'boa compatibilidade',
    analysis: {
      ...base,
      stack: ['React', 'TypeScript', 'Jest', 'Git'],
      requiredRequirements: ['React com TypeScript', 'Testes com Jest'],
      niceToHaveRequirements: ['Acessibilidade'],
      salary: monthly(4_000, 5_000),
      summary: [
        'Construir interfaces do produto em React.',
        'Pede TypeScript, testes e Git.',
        'CLT, remoto, de R$ 4.000 a R$ 5.000.',
      ],
    },
  },
  {
    id: 'backend-junior',
    title: 'Pessoa Desenvolvedora Back-end Jr',
    company: 'Banco Imaginário',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 5,
    shows: 'lacunas de tecnologia',
    analysis: {
      ...base,
      contractType: 'PJ',
      stack: ['Node.js', 'PostgreSQL', 'Docker', 'Redis', 'AWS'],
      requiredRequirements: ['APIs em Node.js', 'SQL'],
      niceToHaveRequirements: ['Redis', 'AWS'],
      salary: monthly(4_500, 6_000),
      summary: [
        'Manter APIs de pagamentos.',
        'Pede Node.js e SQL; Redis e AWS são diferenciais.',
        'PJ, remoto, de R$ 4.500 a R$ 6.000.',
      ],
    },
  },
  {
    id: 'junior-so-no-titulo',
    title: 'Desenvolvedor Full Stack Júnior',
    company: 'Consultoria Exemplo',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 3,
    shows: 'alerta "júnior só no título"',
    analysis: {
      ...base,
      realLevel: 'MID',
      minYearsExperience: 4,
      stack: ['React', 'Node.js', 'TypeScript', 'Kubernetes'],
      requiredRequirements: ['4 anos de experiência', 'Liderança técnica de entregas'],
      salary: monthly(3_800, 4_200),
      summary: [
        'Atuar do front ao deploy em projetos de clientes.',
        'Pede quatro anos de experiência apesar do título.',
        'CLT, remoto, de R$ 3.800 a R$ 4.200.',
      ],
    },
  },
  {
    id: 'sem-salario',
    title: 'Programador Júnior',
    company: 'Software Hipotético',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 8,
    shows: 'alerta "salário não informado"',
    analysis: {
      ...base,
      stack: ['JavaScript', 'Node.js', 'SQL'],
      requiredRequirements: ['Lógica de programação', 'JavaScript'],
      salary: null,
      summary: [
        'Corrigir e evoluir um sistema de gestão.',
        'Pede JavaScript e SQL.',
        'CLT, remoto, salário não informado.',
      ],
    },
  },
  {
    id: 'vaga-antiga',
    title: 'Desenvolvedor React Júnior',
    company: 'Agência Modelo',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 45,
    shows: 'alerta "vaga antiga"',
    analysis: {
      ...base,
      stack: ['React', 'CSS', 'JavaScript'],
      requiredRequirements: ['React'],
      salary: monthly(3_600, 4_000),
      summary: [
        'Criar páginas de campanhas.',
        'Pede React e CSS.',
        'CLT, remoto, de R$ 3.600 a R$ 4.000.',
      ],
    },
  },
  {
    id: 'estagio',
    title: 'Estágio em Desenvolvimento Web',
    company: 'Instituto Exemplo',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 1,
    shows: 'filtro de regime: estágio fora do que a pessoa aceita',
    analysis: {
      ...base,
      realLevel: 'INTERN',
      minYearsExperience: null,
      contractType: 'INTERNSHIP',
      stack: ['JavaScript', 'HTML', 'Git'],
      requiredRequirements: ['Cursar área de tecnologia'],
      salary: null,
      summary: [
        'Apoiar o time de produto web.',
        'Pede estar cursando a graduação.',
        'Estágio remoto, bolsa não informada.',
      ],
    },
  },
  {
    id: 'node-pleno',
    title: 'Desenvolvedor Node.js Pleno',
    company: 'Logística Inventada',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 4,
    shows: 'um nível acima do procurado',
    analysis: {
      ...base,
      realLevel: 'MID',
      minYearsExperience: 3,
      stack: ['Node.js', 'TypeScript', 'PostgreSQL', 'Kafka'],
      requiredRequirements: ['Mensageria'],
      salary: monthly(7_000, 9_000),
      summary: [
        'Evoluir o rastreamento de entregas.',
        'Pede três anos com Node.js e mensageria.',
        'CLT, remoto, de R$ 7.000 a R$ 9.000.',
      ],
    },
  },
  {
    id: 'exige-ingles',
    title: 'Junior Software Engineer',
    company: 'Fictional Labs',
    location: 'Remote, LATAM',
    publishedDaysAgo: 2,
    shows: 'filtro de inglês',
    analysis: {
      ...base,
      requiresEnglish: true,
      contractType: 'PJ',
      stack: ['TypeScript', 'React', 'Node.js'],
      requiredRequirements: ['Fluent English'],
      salary: { min: 30_000, max: 36_000, currency: 'USD', period: 'YEAR' },
      summary: [
        'Atuar em um time internacional.',
        'Exige inglês fluente.',
        'PJ, remoto, pago em dólar.',
      ],
    },
  },
  {
    id: 'presencial',
    title: 'Desenvolvedor Java Júnior',
    company: 'Indústria Exemplo',
    location: 'Contagem, MG',
    publishedDaysAgo: 6,
    shows: 'filtro de modelo de trabalho',
    analysis: {
      ...base,
      workModel: 'ONSITE',
      stack: ['Java', 'Spring Boot', 'Oracle'],
      requiredRequirements: ['Java'],
      salary: monthly(4_000, 4_500),
      summary: [
        'Manter sistemas da fábrica.',
        'Pede Java e Spring Boot.',
        'CLT, presencial em Contagem.',
      ],
    },
  },
  {
    id: 'salario-baixo',
    title: 'Analista Desenvolvedor Júnior',
    company: 'Comércio Inventado',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 7,
    shows: 'filtro de salário mínimo',
    analysis: {
      ...base,
      stack: ['PHP', 'Laravel', 'MySQL'],
      requiredRequirements: ['PHP'],
      salary: monthly(2_200, 2_800),
      summary: [
        'Evoluir a loja virtual.',
        'Pede PHP e MySQL.',
        'CLT, remoto, de R$ 2.200 a R$ 2.800.',
      ],
    },
  },
  {
    id: 'senior',
    title: 'Engenheiro de Software Sênior',
    company: 'Fintech Hipotética',
    location: 'Remoto, Brasil',
    publishedDaysAgo: 2,
    shows: 'filtro de nível',
    analysis: {
      ...base,
      realLevel: 'SENIOR',
      minYearsExperience: 7,
      stack: ['Go', 'Kubernetes', 'AWS'],
      requiredRequirements: ['Arquitetura de sistemas distribuídos'],
      salary: monthly(16_000, 20_000),
      summary: [
        'Desenhar a plataforma de pagamentos.',
        'Pede sete anos de experiência.',
        'CLT, remoto.',
      ],
    },
  },
];
