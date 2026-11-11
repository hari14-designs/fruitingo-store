'use client';

import { useSite } from '@/context/SiteContext';

export default function Toast() {
  const { toast } = useSite();
  return (
    <div className={`success-toast${toast.visible ? ' show' : ''}`} id="success-toast">
      <div className="success-toast-icon">
        <i className="fa-solid fa-check"></i>
      </div>
      <div className="success-toast-content">
        <h4 id="toast-title">{toast.title || 'Success'}</h4>
        <p id="toast-message">{toast.message || 'Operation completed successfully'}</p>
      </div>
    </div>
  );
}
