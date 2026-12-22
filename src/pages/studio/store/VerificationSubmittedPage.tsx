import { Navigate, useLocation } from 'react-router-dom';

export default function VerificationSubmittedPage() {
  const location = useLocation();
  return <Navigate replace to={{ pathname: '/studio/verification', search: location.search, hash: location.hash }} state={location.state} />;
}
