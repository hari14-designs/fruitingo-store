'use client';

import { useState } from 'react';
import { useSite } from '@/context/SiteContext';
import AdminLogin from '@/features/admin/components/AdminLogin';
import AdminDashboard from '@/features/admin/components/AdminDashboard';
import AdminModals from '@/features/admin/components/AdminModals';
import '@/features/admin/admin.css';

export default function AdminPage() {
  const { adminLoggedIn } = useSite();
  const [modal, setModal] = useState<'password' | 'recovery' | 'forgot' | null>(null);

  return (
    <>
      {adminLoggedIn ? (
        <AdminDashboard onOpenPassword={() => setModal('password')} onOpenRecovery={() => setModal('recovery')} />
      ) : (
        <AdminLogin />
      )}
      <AdminModals openKind={modal} setOpenKind={setModal} />
      {/* customer details modal is rendered inside AdminDashboard */}
    </>
  );
}
