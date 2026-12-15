import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Shell, Toaster, useResolvedTheme } from './components/Layout';
import { ModalHost } from './flows/OtherFlows';
import { AccountDetailPage, AccountsPage } from './pages/Accounts';
import { CardsPage } from './pages/Cards';
import { HistoryPage } from './pages/History';
import { HomePage } from './pages/Home';
import { ProfilePage } from './pages/Profile';
import { StatsPage } from './pages/Stats';
import { TransfersPage } from './pages/Transfers';
import { useBank } from './store/bank';

function usePageTitle(pathname: string) {
  useEffect(() => {
    const map: [string, string][] = [
      ['/comptes', 'Comptes'],
      ['/cartes', 'Cartes'],
      ['/virements', 'Virements'],
      ['/historique', 'Historique'],
      ['/statistiques', 'Statistiques'],
      ['/profil', 'Profil'],
    ];
    const t = map.find(([p]) => pathname.startsWith(p))?.[1] ?? 'Accueil';
    document.title = `${t} · Velora`;
    window.scrollTo({ top: 0 });
  }, [pathname]);
}

export function App() {
  const location = useLocation();
  const theme = useResolvedTheme();
  const reduceMotion = useBank((s) => s.settings.reduceMotion);
  usePageTitle(location.pathname);

  // Virements automatiques : crédite les créneaux écoulés à l'ouverture, au retour sur l'appli et chaque minute.
  useEffect(() => {
    const tick = () => useBank.getState().tick();
    tick();
    const id = window.setInterval(tick, 60_000);
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#09090d' : '#f6f6f3');
  }, [theme, reduceMotion]);

  const section = '/' + (location.pathname.split('/')[1] ?? '');

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <Shell>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={section} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/comptes" element={<AccountsPage />} />
              <Route path="/comptes/:id" element={<AccountDetailPage />} />
              <Route path="/cartes" element={<CardsPage />} />
              <Route path="/virements" element={<TransfersPage />} />
              <Route path="/historique" element={<HistoryPage />} />
              <Route path="/statistiques" element={<StatsPage />} />
              <Route path="/profil" element={<ProfilePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </Shell>
      <ModalHost />
      <Toaster />
    </MotionConfig>
  );
}
