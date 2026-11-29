import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';

import { PublicOnly, RequireAuth } from './auth/guards';
import { AuthPage } from './features/auth/AuthPage';
import { FeedPage } from './features/jobs/FeedPage';
import { JobsPage } from './features/jobs/JobsPage';
import { AppLayout } from './layout/AppLayout';

// Telas com dependências pesadas (Markdown, formulários) são baixadas ao abrir.
const AgendaPage = lazy(async () => ({
  default: (await import('./features/agenda/AgendaPage')).AgendaPage,
}));
const ApplicationPage = lazy(async () => ({
  default: (await import('./features/board/ApplicationPage')).ApplicationPage,
}));
const BoardPage = lazy(async () => ({
  default: (await import('./features/board/BoardPage')).BoardPage,
}));
const InsightsPage = lazy(async () => ({
  default: (await import('./features/insights/InsightsPage')).InsightsPage,
}));
const JobResumePage = lazy(async () => ({
  default: (await import('./features/tailoring/JobResumePage')).JobResumePage,
}));
const TailoringPage = lazy(async () => ({
  default: (await import('./features/tailoring/TailoringPage')).TailoringPage,
}));
const JobDetailPage = lazy(async () => ({
  default: (await import('./features/jobs/JobDetailPage')).JobDetailPage,
}));
const ManualJobPage = lazy(async () => ({
  default: (await import('./features/jobs/ManualJobPage')).ManualJobPage,
}));
const OnboardingPage = lazy(async () => ({
  default: (await import('./features/onboarding/OnboardingPage')).OnboardingPage,
}));
const ProfilePage = lazy(async () => ({
  default: (await import('./features/profile/ProfilePage')).ProfilePage,
}));
const ResumePage = lazy(async () => ({
  default: (await import('./features/resume/ResumePage')).ResumePage,
}));

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnly />}>
        <Route path="/entrar" element={<AuthPage key="login" mode="login" />} />
        <Route path="/cadastro" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<FeedPage />} />
          <Route path="/vagas" element={<JobsPage />} />
          <Route path="/candidaturas" element={<BoardPage />} />
          <Route path="/candidaturas/:id" element={<ApplicationPage />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/painel" element={<InsightsPage />} />
          <Route path="/vagas/nova" element={<ManualJobPage />} />
          <Route path="/vagas/:id" element={<JobDetailPage />} />
          <Route path="/vagas/:id/curriculo" element={<JobResumePage />} />
          <Route path="/ajustes/:id" element={<TailoringPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/curriculo/:id" element={<ResumePage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
