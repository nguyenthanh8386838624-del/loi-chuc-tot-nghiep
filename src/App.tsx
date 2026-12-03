/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { InvitationPage } from './pages/InvitationPage';
import { NewWishPage } from './pages/NewWishPage';
import { MemoriesPage } from './pages/MemoriesPage';
import { AdminPage } from './pages/AdminPage';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<InvitationPage />} />
          <Route path="/invite/:token" element={<InvitationPage />} />
          <Route path="/wishes/new" element={<NewWishPage />} />
          <Route path="/memories" element={<MemoriesPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
