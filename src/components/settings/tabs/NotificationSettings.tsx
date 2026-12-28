import Switch from '@/components/ui/Switch';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import NotificationInfo from './NotificationInfo';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import { useSearchParams } from 'react-router-dom';
import { useNotificationSettings } from '@/notifications/useNotificationSettings';
import { getNotificationSection, PUSH_MASTER_TOGGLE, QUIET_HOURS_TOGGLE, readToggle,
  shopperNotificationSection, summarizeNotificationSection, visibleNotificationSections, visibleNotificationToggles,
  type NotificationToggle } from '@/notifications/notificationSections';
import { isValidQuietHour, type NotificationSettings as Settings } from '@/notifications/notificationSettings';

function Toggle({ item, settings, pending, onToggle }: {
  item: NotificationToggle; settings: Settings; pending: boolean;
  onToggle: (item: NotificationToggle, value: boolean) => void;
}) {
  const value = readToggle(settings, item);
  return <div className="flex min-w-0 items-center justify-between gap-3 border-b border-theme last:border-b-0">
    <div className="min-w-0 flex-1 break-words">
      <p id={item.id + '-label'} className="py-2 text-sm font-medium leading-snug">{item.label}</p>
      {item.description && <p id={item.id + '-description'} className="sr-only">{item.description}</p>}
    </div>
    <Switch checked={value} labelledBy={item.id + '-label'}
      describedBy={item.description ? item.id + '-description' : undefined} busy={pending}
      className="min-h-11" onChange={(next) => onToggle(item, next)} />
  </div>;
}

export default function NotificationSettings({ brandAlerts, shopper = false }: { brandAlerts?: ReactNode; shopper?: boolean }) {
  const controller = useNotificationSettings();
  const { settings, loading, loadError, reload, isPending, failed, retryFailed, dismissFailure, patch } = controller;
  const [params, setParams] = useSearchParams();
  const sectionId = params.get('notificationSection');
  const found = getNotificationSection(sectionId);
  const section = found && shopper ? shopperNotificationSection(found) : found;
  const heading = useRef<HTMLHeadingElement>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  useEffect(() => { heading.current?.focus(); setTimeError(null); }, [sectionId]);
  const open = (id: string | null) => { const next = new URLSearchParams(params);
    if (id) next.set('notificationSection', id); else next.delete('notificationSection'); setParams(next); };
  const onToggle = (item: NotificationToggle, value: boolean) => { void patch({ section: item.section, key: item.key, value }); };
  const ready = (settings: Settings) => {
    const pushOn = settings.push.enabled;
    const sections = visibleNotificationSections(settings).filter(item => item.id !== 'device')
      .map(item => shopper ? shopperNotificationSection(item) : item);
    const renderToggle = (item: NotificationToggle) => <Toggle key={item.id} item={item} settings={settings} pending={isPending(item)} onToggle={onToggle} />;
    const master = { ...PUSH_MASTER_TOGGLE, description: 'Allow push notifications on phones registered with your ARU account. Phone permission is managed in the ARU app.' };
    const saveTime = (key: 'quietHoursStart' | 'quietHoursEnd', value: string) => {
      if (value && !isValidQuietHour(value)) { setTimeError('Choose a valid time.'); return; }
      setTimeError(null);
      if (value !== (settings.push[key] ?? '')) void patch({ section: 'push', key, value: value || null });
    };
    return <>
      {failed && <div role="alert" className="space-y-2"><p>Setting was not saved. {failed.message}</p>
        <div className="flex flex-wrap gap-4"><button type="button" className="min-h-11 font-semibold text-primary" onClick={retryFailed}>Retry</button>
          <button type="button" className="min-h-11" onClick={dismissFailure}>Dismiss</button></div></div>}
      {sectionId && (!section || section.id === 'device') ? <p role="alert">This section is unavailable here. Phone registration can be checked in the ARU app.</p> : section ? <section data-settings-section>
        {section.requiresPush && !pushOn ? <div><p className="text-sm text-gray-600 dark:text-gray-300">Push is off. Your choices are kept.</p>{renderToggle(master)}</div>
        : section.id === 'quiet-hours' ? <div>{renderToggle(QUIET_HOURS_TOGGLE)}
          <NotificationInfo label="How quiet hours work">Non-urgent push alerts pause at these times (UTC). Set both times. Equal times pause them all day.</NotificationInfo>
          {settings.push.quietHoursEnabled && <div className="space-y-2 pt-2">
            <div className="grid min-w-0 grid-cols-2 gap-2">{(['quietHoursStart', 'quietHoursEnd'] as const).map((key, index) => <label key={key} className="flex min-w-0 flex-col gap-1 text-xs">
              {index === 0 ? 'Starts (UTC)' : 'Ends (UTC)'}
              <input key={settings.push[key] ?? 'unset'} type="time" defaultValue={settings.push[key] ?? ''}
                disabled={isPending({ section: 'push', key })} onBlur={event => saveTime(key, event.target.value)}
                className="min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-transparent px-2 text-sm dark:border-gray-600" />
            </label>)}</div>
            {(!settings.push.quietHoursStart || !settings.push.quietHoursEnd) && <p role="status">Choose both times to apply quiet hours.</p>}
            {timeError && <p role="alert">{timeError}</p>}
          </div>}
        </div> : <div>{visibleNotificationToggles(section, settings).map(renderToggle)}
          {section.id === 'messaging' && <NotificationInfo label="Permissions and receipts">
            <ul className="space-y-1">
              <li>Browser alerts require browser permission and ARU open in the background.</li>
              <li>Read receipts share read status both ways. Off means you don’t send or see read receipts.</li>
              <li>Delivery receipts show double ticks. Off shows single ticks both ways.</li>
            </ul>
          </NotificationInfo>}
        </div>}
      </section> : <>
        <section data-settings-section>
          <SettingsSectionHeading className="!text-xs !font-semibold text-gray-600 dark:text-gray-300">Push delivery</SettingsSectionHeading>
          {renderToggle(master)}
          <NotificationInfo label="Phone permissions">Push goes to phones registered with your ARU account. Manage phone permission in the ARU app.</NotificationInfo>
        </section>
        {pushOn && <section data-settings-section><SettingsSectionHeading className="!text-xs !font-semibold text-gray-600 dark:text-gray-300">Delivery options</SettingsSectionHeading>
          {sections.filter(item => item.group === 'phone').map(item => <SectionLink key={item.id} emoji={item.emoji} title={item.title} summary={summarizeNotificationSection(item, settings)} onClick={() => open(item.id)} />)}
        </section>}
        <section data-settings-section><SettingsSectionHeading className="!text-xs !font-semibold text-gray-600 dark:text-gray-300">What you hear about</SettingsSectionHeading>
          {!pushOn && <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">Push is off. These choices still apply to your ARU inbox.</p>}
          {sections.filter(item => item.group === 'topics').map(item => <SectionLink key={item.id} emoji={item.emoji} title={item.title} summary={summarizeNotificationSection(item, settings)} onClick={() => open(item.id)} />)}
        </section>
      </>}
    </>;
  };

  const detailsHelp = section?.id === 'security' ? 'These are in-app sign-in and sign-out alerts. Security emails are separate.' :
    section?.id === 'alerts' ? 'These choices apply on registered phones. Change phone permissions in the ARU app.' :
    null;
  return <div className="min-w-0 space-y-3 text-sm text-gray-900 dark:text-white sm:space-y-4">
    <header className="min-w-0">
      {sectionId && <button type="button" onClick={() => open(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm font-semibold text-primary focus-visible:outline focus-visible:outline-2"><span aria-hidden="true">👈</span> Notification settings</button>}
      <h1 ref={heading} tabIndex={-1} className="break-words text-lg font-semibold sm:text-xl">{section?.title ?? 'Notification settings'}</h1>
      {detailsHelp && <NotificationInfo label="About this section">{detailsHelp}</NotificationInfo>}
    </header>
    {brandAlerts && <div hidden={Boolean(sectionId)}>{brandAlerts}</div>}
    {loading && !settings ? <p role="status">Loading notification settings…</p> : !settings ? (
      <div role="alert"><p>{loadError ?? 'Notification settings are unavailable.'}</p>
        <button type="button" className="mt-3 min-h-11 font-semibold text-primary" onClick={reload}>Retry</button>
      </div>
    ) : ready(settings)}
  </div>;
}
function SectionLink({ emoji, title, summary, onClick }: { emoji: string; title: string; summary: string; onClick: () => void }) {
  return <button type="button" className="flex min-h-11 w-full min-w-0 items-center gap-2.5 border-b border-theme py-1.5 text-left last:border-b-0 focus-visible:outline focus-visible:outline-2" onClick={onClick}>
    <span aria-hidden="true" className="w-5 shrink-0 text-center">{emoji}</span>
    <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug">{title}</span>
    <span className="max-w-[45%] break-words text-right text-xs text-gray-600 dark:text-gray-300">{summary}</span>
    <span aria-hidden="true" className="shrink-0">›</span>
  </button>;
}
