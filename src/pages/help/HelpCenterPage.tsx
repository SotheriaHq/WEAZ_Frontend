import { Link } from 'react-router-dom';
import { PRODUCT_NAME } from '@/brand/identity';

const CONTACTS = [
  { label: 'Orders, returns and general help', email: 'support@weaz.me' },
  { label: 'Privacy, your data and account deletion', email: 'privacy@weaz.me' },
  { label: 'Legal and regulatory questions', email: 'legal@weaz.me' },
];

const TOPICS = [
  { label: 'Find your size', to: '/size-charts' },
  { label: 'What the verified badge means', to: '/help/verified-badge' },
  { label: 'Buyer Marketplace Policy', to: '/buyer-policy' },
  { label: 'Payment, Billing, and Subscription Policy', to: '/payment-policy' },
  { label: 'Delete your account', to: '/account/delete' },
  { label: 'All legal documents', to: '/legal' },
];

/** The help page that the legal documents and the profile menu point to. */
export default function HelpCenterPage() {
  return (
    <main className="wiez-shell-bg min-h-screen px-4 py-12 text-slate-950 dark:text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-black sm:text-4xl">{PRODUCT_NAME} help</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          For an order, the quickest way is the conversation on that order. For anything else, write to the team below.
        </p>

        <h2 className="mt-8 text-lg font-bold">Contact us</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {CONTACTS.map((contact) => (
            <li key={contact.email}>
              {contact.label}:{' '}
              <a className="font-semibold text-link" href={`mailto:${contact.email}`}>{contact.email}</a>
            </li>
          ))}
        </ul>

        <h2 className="mt-8 text-lg font-bold">Guides and policies</h2>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {TOPICS.map((topic) => (
            <li key={topic.to}>
              <Link className="font-semibold text-link" to={topic.to}>{topic.label}</Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
