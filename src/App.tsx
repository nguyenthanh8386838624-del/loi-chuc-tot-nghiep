/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { InvitationPage } from './pages/InvitationPage';
import { NewWishPage } from './pages/NewWishPage';
import { MemoriesPage } from './pages/MemoriesPage';
import { AdminPage } from './pages/AdminPage';
import { AmbientBackdrop } from './components/AmbientBackdrop';

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10"
      >
        <Routes location={location}>
          <Route path="/" element={<InvitationPage />} />
          <Route path="/invite/:token" element={<InvitationPage />} />
          <Route path="/wishes/new" element={<NewWishPage />} />
          <Route path="/memories" element={<MemoriesPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <div className="relative min-h-screen bg-[#081726]">
          <AmbientBackdrop />
          <AnimatedRoutes />
        </div>
      </BrowserRouter>
    </MotionConfig>
  );
}
