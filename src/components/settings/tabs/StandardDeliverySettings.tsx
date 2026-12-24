import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, type SessionRequestConfig } from '@/api/httpClient';
import { unwrapApiResponse, type ApiSuccessPayload } from '@/types/auth';
import Button from '@/components/ui/Button';
import TextField from '@/components/forms/TextField';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { SettingsSectionHeading } from '../SettingsSectionHeading';

const endpoint = '/store/policies/standard-delivery-options';
const dayKeys = ['dispatchMinDays', 'dispatchMaxDays', 'transitMinDays', 'transitMaxDays'] as const;
type DayKey = typeof dayKeys[number];
type Rule = Record<DayKey, number> & {
  countryCode: string; subdivisionCode: string; methodId: string; timeZone: string;
  currency: 'NGN'; calendar: 'CALENDAR_DAYS'; rateMinor: number;
};
type Choice = { destinationId: string; countryCode: string; countryLabel: string; subdivisionCode: string; subdivisionLabel: string; timeZones: string[] };
type Contract = {
  enabled: boolean; revision: string | null; destinations: Choice[];
  methods: { methodId: string; label: string }[]; rules: Rule[]; currencies: string[]; calendars: string[];
};
type Fields = Record<DayKey, string> & { destinationId: string; methodId: string; timeZone: string; rate: string };
const empty: Fields = { destinationId: '', methodId: '', timeZone: '', rate: '', dispatchMinDays: '', dispatchMaxDays: '', transitMinDays: '', transitMaxDays: '' };
const keyFor = (rule: Rule) => [rule.countryCode, rule.subdivisionCode, rule.methodId].join(':');
const dateFieldLabel: Record<DayKey, string> = {
  dispatchMinDays: 'Earliest dispatch', dispatchMaxDays: 'Latest dispatch',
  transitMinDays: 'Shortest transit', transitMaxDays: 'Longest transit',
};
const major = (minor: number) => (minor / 100).toFixed(2);
const validDay = (value: string) => /^\d{1,3}$/.test(value) && Number(value) <= 365;
const validRate = (value: string) => /^\d{1,9}(?:\.\d{1,2})?$/.test(value);
function rateMinor(value: string) {
  const [whole, fractional = ''] = value.split('.');
  return Number(whole) * 100 + Number(fractional.padEnd(2, '0'));
}

function validContract(contract: Contract): boolean {
  return Boolean(contract?.enabled && typeof contract.revision === 'string' && contract.revision &&
    Array.isArray(contract.destinations) && contract.destinations.length &&
    contract.destinations.every(row => row.destinationId && row.countryCode && row.subdivisionCode &&
      Array.isArray(row.timeZones) && row.timeZones.length && row.timeZones.every(zone => typeof zone === 'string' && zone)) &&
    Array.isArray(contract.methods) && contract.methods.length && contract.methods.every(row => row.methodId && row.label) &&
    Array.isArray(contract.rules) && contract.rules.length <= 100 && contract.rules.every(rule =>
      rule && typeof rule.countryCode === 'string' && typeof rule.subdivisionCode === 'string' &&
      typeof rule.methodId === 'string' && typeof rule.timeZone === 'string' &&
      rule.currency === 'NGN' && rule.calendar === 'CALENDAR_DAYS' && Number.isSafeInteger(rule.rateMinor) &&
      dayKeys.every(key => Number.isInteger(rule[key]))) && Array.isArray(contract.currencies) && contract.currencies.includes('NGN') &&
    Array.isArray(contract.calendars) && contract.calendars.includes('CALENDAR_DAYS'));
}

export default function StandardDeliverySettings() {
  const inputId = useId();
  const [contract, setContract] = useState<Contract | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [fields, setFields] = useState<Fields | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState<'load' | 'save' | null>(null);
  const [changed, setChanged] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const ruleScope = useRef<{ identity: string; scope: number } | null>(null);

  const run = async (operation: 'load' | 'save') => {
    if (request.current || (operation === 'save' && (!contract?.revision || !changed || conflict || fields))) return;
    const identity = getApiSecurityIdentity(), scope = getApiSessionScope();
    if (!identity) return;
    if (operation === 'save' && (ruleScope.current?.identity !== identity || ruleScope.current.scope !== scope)) {
      setConflict(true); setError('Your sign-in changed. Reload saved rules before editing again.'); return;
    }
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && request.current === controller &&
      identity === getApiSecurityIdentity() && scope === getApiSessionScope();
    setPending(operation); setError(''); setNotice('');
    const config: SessionRequestConfig = { signal: controller.signal, _authScope: scope, _securityIdentity: identity ?? undefined };
    try {
      const reply = operation === 'load'
        ? await apiClient.get<ApiSuccessPayload<Contract>>(endpoint, config)
        : await apiClient.patch<ApiSuccessPayload<Contract>>(endpoint, {
          standardDeliveryRules: rules,
          standardDeliveryRulesExpectedRevision: contract!.revision,
        }, config);
      if (!current()) return;
      const next = unwrapApiResponse<Contract>(reply.data);
      if (next?.enabled === false) {
        ruleScope.current = null;
        setContract(null); setRules([]); setFields(null); setEditing(null); setChanged(false); setConflict(false);
        if (operation === 'save') setError('Standard delivery settings are unavailable. Your changes were not confirmed.');
        return;
      }
      if (!validContract(next)) {
        if (operation === 'save') setConflict(true);
        setError('Standard delivery settings could not be confirmed. Reload to check the saved rules.');
        return;
      }
      ruleScope.current = { identity, scope };
      setContract(next); setRules(next.rules); setChanged(false); setConflict(false); setFields(null); setEditing(null);
      if (operation === 'save') setNotice('Standard delivery rules saved.');
    } catch (failure) {
      if (!current()) return;
      const status = isAxiosError(failure) ? failure.response?.status : null;
      if (operation === 'load' && status === 404 && !contract) { setError(''); return; }
      if (operation === 'save' && status === 409) {
        setConflict(true); setError('These rules changed elsewhere. Reload saved rules to replace this draft before editing again.'); return;
      }
      if (operation === 'save' && (!status || status >= 500)) {
        setConflict(true); setError('Save was not confirmed. Reload to check the saved rules before making another change.'); return;
      }
      setError(operation === 'save' ? 'Could not save the rules. Check the details and try again.' : 'Could not load standard delivery rules.');
    } finally {
      if (request.current === controller) { request.current = null; if (!controller.signal.aborted) setPending(null); }
    }
  };
  useEffect(() => {
    void run('load');
    return () => { request.current?.abort(); request.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!contract && !error) return null;
  const destination = contract?.destinations.find(row => fields?.destinationId === row.destinationId);
  const busy = pending !== null;
  const hasUnavailableRule = rules.some(rule => !contract?.destinations.some(row => row.countryCode === rule.countryCode &&
    row.subdivisionCode === rule.subdivisionCode && row.timeZones.includes(rule.timeZone)) ||
    !contract?.methods.some(method => method.methodId === rule.methodId));
  const optionFor = (row: Rule) => contract?.destinations.find(d => d.countryCode === row.countryCode && d.subdivisionCode === row.subdivisionCode);
  const addRule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    if (!fields || !destination || !contract?.methods.some(method => method.methodId === fields.methodId) ||
      !destination.timeZones.includes(fields.timeZone) || !dayKeys.every(key => validDay(fields[key])) ||
      !validRate(fields.rate) || rateMinor(fields.rate) > 10_000_000_000 ||
      Number(fields.dispatchMinDays) > Number(fields.dispatchMaxDays) || Number(fields.transitMinDays) > Number(fields.transitMaxDays)) {
      setError('Choose a destination, delivery method and time zone. Enter valid day ranges and a shipping fee.'); return;
    }
    const rule: Rule = {
      countryCode: destination.countryCode, subdivisionCode: destination.subdivisionCode, methodId: fields.methodId,
      timeZone: fields.timeZone, currency: 'NGN', calendar: 'CALENDAR_DAYS', rateMinor: rateMinor(fields.rate),
      dispatchMinDays: Number(fields.dispatchMinDays), dispatchMaxDays: Number(fields.dispatchMaxDays),
      transitMinDays: Number(fields.transitMinDays), transitMaxDays: Number(fields.transitMaxDays),
    };
    if (rules.some(row => keyFor(row) === keyFor(rule) && keyFor(row) !== editing)) {
      setError('A rule already exists for that destination and delivery method.'); return;
    }
    setRules(existing => editing ? existing.map(row => keyFor(row) === editing ? rule : row) : [...existing, rule]);
    setChanged(true); setFields(null); setEditing(null);
  };
  return <section aria-label="Standard delivery rules" className="mt-6 min-w-0 space-y-4 rounded-xl border border-border/50 p-4">
    <SettingsSectionHeading as="h3">Standard delivery dates</SettingsSectionHeading>
    {contract ? <p className="text-sm">Set calendar-day dispatch and transit ranges for your saved delivery methods. Checkout only uses these rules where confirmed delivery dates are enabled.</p> : null}
    {error ? <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
    {notice ? <p role="status" className="text-sm">{notice}</p> : null}
    {!contract || conflict ? <Button type="button" variant="secondary" size="sm" loading={pending === 'load'} disabled={busy} onClick={() => void run('load')}>Reload delivery rules</Button> : null}
    {contract && !conflict ? <>
      {!rules.length ? <p className="text-sm">No delivery rules configured.</p> : null}
      {hasUnavailableRule ? <p role="status" className="text-sm">Update or remove unavailable rules before saving.</p> : null}
      <ul className="space-y-2">
        {rules.map(row => {
          const match = optionFor(row);
          const method = contract.methods.find(option => option.methodId === row.methodId);
          return <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 p-2.5 text-sm" key={keyFor(row)}>
            <div className="min-w-0 break-words">
              <p className="font-medium">{match ? `${match.subdivisionLabel}, ${match.countryLabel}` : 'Unavailable destination'} · {method?.label ?? 'Unavailable delivery method'}</p>
              <p>Dispatch {row.dispatchMinDays}–{row.dispatchMaxDays} days · Transit {row.transitMinDays}–{row.transitMaxDays} days · <strong className="text-primary">₦{major(row.rateMinor)}</strong></p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={busy || Boolean(fields)} onClick={() => {
                setEditing(keyFor(row)); setError(''); setFields({
                  destinationId: match?.destinationId ?? '', methodId: method?.methodId ?? '',
                  timeZone: match?.timeZones.includes(row.timeZone) ? row.timeZone : '', rate: major(row.rateMinor),
                  dispatchMinDays: String(row.dispatchMinDays), dispatchMaxDays: String(row.dispatchMaxDays),
                  transitMinDays: String(row.transitMinDays), transitMaxDays: String(row.transitMaxDays),
                });
              }}>Edit rule</Button>
              <Button type="button" size="sm" variant="link" disabled={busy || Boolean(fields)} onClick={() => {
                setRules(items => items.filter(item => keyFor(item) !== keyFor(row))); setChanged(true); setError('');
              }}>Remove rule</Button>
            </div>
          </li>;
        })}
      </ul>
      {fields ? <form onSubmit={addRule} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <UniversalSelect label="Destination" placeholder="Choose a destination" value={fields.destinationId}
            options={contract.destinations.map(row => ({ value: row.destinationId, label: `${row.subdivisionLabel}, ${row.countryLabel}` }))}
            onChange={destinationId => setFields({ ...fields, destinationId, timeZone: '' })} />
          <UniversalSelect label="Delivery method" placeholder="Choose a method" value={fields.methodId}
            options={contract.methods.map(row => ({ value: row.methodId, label: row.label }))}
            onChange={methodId => setFields({ ...fields, methodId })} />
          <UniversalSelect label="Time zone" placeholder="Choose a time zone" value={fields.timeZone}
            options={destination?.timeZones.map(value => ({ value, label: value })) ?? []}
            onChange={timeZone => setFields({ ...fields, timeZone })} />
          <div>
            <label htmlFor={inputId + '-rate'} className="mb-1 block text-sm font-medium">Shipping fee (₦)</label>
            <TextField id={inputId + '-rate'} value={fields.rate} inputMode="decimal" maxLength={12} onChange={event => setFields({ ...fields, rate: event.target.value })} />
          </div>
          {dayKeys.map(key => <div key={key}>
            <label htmlFor={inputId + '-' + key} className="mb-1 block text-sm font-medium">{dateFieldLabel[key]} (days)</label>
            <TextField id={inputId + '-' + key} value={fields[key]} inputMode="numeric" maxLength={3}
              onChange={event => setFields({ ...fields, [key]: event.target.value })} />
          </div>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" variant="secondary">{editing ? 'Update rule' : 'Add rule'}</Button>
          <Button type="button" size="sm" variant="link" onClick={() => { setFields(null); setEditing(null); setError(''); }}>Cancel edit</Button>
        </div>
      </form> : null}
      <div className="flex flex-wrap gap-2">
        {!fields && rules.length < 100 ? <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => { setFields(empty); setError(''); }}>New rule</Button> : null}
        <Button type="button" size="sm" variant="brand" loading={pending === 'save'} disabled={busy || !changed || Boolean(fields) || hasUnavailableRule} onClick={() => void run('save')}>Save delivery rules</Button>
      </div>
    </> : null}
  </section>;
}
