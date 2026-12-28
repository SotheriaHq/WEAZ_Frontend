import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { showNotice } from '@/components/ui/NoticeModal';

/** Sends a person home from a page that isn't theirs and says why. */
export default function HomeWithNotice({ message }: { message: string }) {
  useEffect(() => { showNotice({ message, tone: 'info' }); }, [message]);
  return <Navigate to="/" replace />;
}
