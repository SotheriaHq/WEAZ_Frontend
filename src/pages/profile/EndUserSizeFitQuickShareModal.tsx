import React, { useEffect, useId, useMemo, useState, useRef } from 'react';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useScrollLock } from '@/hooks/useScrollLock';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
import type { SizeFitShareDto, SizeFitSharePolicy, SizeFitSharesPayload } from '@/types/sizeFit';
import SearchApi from '@/api/SearchApi';
import MediaRenderer from '@/components/media/MediaRenderer';
import type { SearchItem } from '@/types/search';
import { shareFittingsError } from './shareFittingsError';

interface EndUserSizeFitQuickShareModalProps {
  open: boolean;
  saving: boolean;
  sharePolicy: SizeFitSharePolicy;
  shares: SizeFitSharesPayload | null;
  visibility?: 'PRIVATE' | 'PUBLIC';
  onReloadShares?: () => void;
  onClose: () => void;
  onShare: (payload: SizeFitShareDto) => Promise<void>;
  onRespond: (shareId: string, decision: 'APPROVE' | 'REJECT' | 'REVOKE') => Promise<void>;
}

export const EndUserSizeFitQuickShareModal: React.FC<EndUserSizeFitQuickShareModalProps> = ({
  open,
  saving,
  sharePolicy,
  shares,
  visibility,
  onReloadShares,
  onClose,
  onShare,
  onRespond,
}) => {
  const dialogRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const shareErrorId = useId();
  useOverlayBackClose(open, onClose);
  useFocusTrap({
    active: open,
    containerRef: dialogRef,
    onEscape: onClose,
    initialFocusSelector: '[data-quick-share-close]',
    preventFocusScroll: true,
  });
  useScrollLock(open, false);

  const [shareTarget, setShareTarget] = useState('');
  const [shareNote, setShareNote] = useState('');
  const [canReshare, setCanReshare] = useState(false);
  const [activeTab, setActiveTab] = useState<'share' | 'incoming' | 'granted'>('share');

  const [shareError, setShareError] = useState<string | null>(null);
  const chosenTarget = useRef<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SearchItem[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [showSuggestionsDropdown, setShowSuggestionsDropdown] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const granted = (shares?.sharesGiven ?? []).filter((item) => item.status === 'APPROVED' && typeof item.id === 'string');

  const incomingPending = useMemo(
    () => (Array.isArray(shares?.incoming) ? shares.incoming : []),
    [shares],
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowSuggestionsDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = shareTarget.trim();
    if (trimmed.length < 2 || trimmed === chosenTarget.current) {
      setSuggestions([]);
      setShowSuggestionsDropdown(false);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      setSuggestLoading(true);
      SearchApi.search({ q: trimmed, type: 'profile', limit: 8 }, controller.signal)
        .then((res) => {
          if (res?.items) {
            // Only a username can receive a share; a name alone can't be looked up.
            const people = res.items.filter((item) => item.subtitle);
            setSuggestions(people);
            setShowSuggestionsDropdown(people.length > 0);
          }
        })
        .catch(() => {})
        .finally(() => {
          setSuggestLoading(false);
        });
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [shareTarget]);

  if (!open) return null;

  const handleShare = async () => {
    if (!shareTarget.trim()) return;
    setShareError(null);
    try {
      await onShare({
        targetUserIdentifier: shareTarget.trim(),
        canReshare,
        note: shareNote.trim() || undefined,
      });
    } catch (error) {
      setShareError(shareFittingsError(error));
      return;
    }
    setShareTarget('');
    setShareNote('');
    setCanReshare(false);
    setShowSuggestionsDropdown(false);
  };

  const handleSelectSuggestion = (username: string) => {
    chosenTarget.current = username;
    setShareError(null);
    setShareTarget(username);
    setShowSuggestionsDropdown(false);
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-layer-modal flex items-center justify-center p-2 sm:p-6">
        <div
          className="absolute inset-0 z-0 bg-black/55 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />

        <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1} className="relative z-10 w-full max-w-2xl rounded-3xl neu-modal-surface shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] sm:max-h-[min(88vh,720px)]">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 z-20 inline-flex items-center justify-center h-9 w-9 rounded-xl neu-modal-inset focus-visible:ring-2 focus-visible:ring-indigo-400"
            aria-label="Close"
            data-quick-share-close
          >
            <span aria-hidden="true" className="text-[color:var(--neu-text-muted)]">✕</span>
          </button>

          <div className="p-5 shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 pr-10">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500 to-indigo-500 text-white grid place-items-center text-base" aria-hidden="true">
                  📤
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="text-lg font-semibold text-[color:var(--neu-text)]">Quick Share</h2>
                  <p id={descriptionId} className="text-xs text-[color:var(--neu-text-muted)]">
                    Share your size/fits profile fast. Requests are handled here.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Premium tabs system with active bottom borders using Framer Motion (no shaking) */}
          <div className="mx-5 mb-4 flex flex-wrap border-b border-gray-100 dark:border-white/10 relative shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('share')}
              className={`relative px-4 pb-2 text-xs font-bold transition-colors focus:outline-none ${
                activeTab === 'share'
                  ? 'aru-selected text-theme'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white'
              }`}
            >
              <span className="relative z-10">Share Settings & Send</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('incoming')}
              className={`relative px-4 pb-2 text-xs font-bold transition-colors focus:outline-none flex items-center gap-1.5 ${
                activeTab === 'incoming'
                  ? 'aru-selected text-theme'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white'
              }`}
            >
              <span className="relative z-10">Incoming Requests</span>
              {incomingPending.length > 0 ? (
                <span className="relative z-10 inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-calm text-[10px] font-black text-calm-on">
                  {incomingPending.length}
                </span>
              ) : null}
            </button>
            <button type="button" aria-pressed={activeTab === 'granted'}
              onClick={() => { setRevokeId(null); setActiveTab('granted'); }}
              className={`relative min-h-9 px-3 pb-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 ${activeTab === 'granted' ? 'border-b-2 border-transparent aru-selected' : 'text-gray-500 dark:text-gray-400'}`}>
              Granted access
            </button>
          </div>

          <div className="px-5 pb-5 space-y-4 flex-1 overflow-y-auto scrollbar-hide">
            {activeTab === 'granted' ? (
                <section aria-labelledby="fitting-granted-access-title" className="rounded-2xl neu-modal-inset p-4 text-[color:var(--neu-text)]">
                  <h3 id="fitting-granted-access-title" className="text-sm font-semibold">Granted access</h3>
                  <p className="mt-2 text-xs text-[color:var(--neu-text-muted)]">{visibility === 'PUBLIC' ? 'Your profile is public. Removing a grant does not make it private.' : 'Grants stay active until revoked.'}</p>
                  {shares == null ? (
                    <div role="status" className="mt-3 text-sm">
                      Access list unavailable.
                      {onReloadShares && <button type="button" className="ml-2 min-h-9 font-semibold underline" onClick={onReloadShares}>Retry</button>}
                    </div>
                  ) : granted.length === 0 ? <p className="mt-3 text-sm">No active grants.</p> : (
                    <ul className="mt-3 space-y-2">
                      {granted.map((entry) => {
                        const id = String(entry.id);
                        const viewer = entry.viewer as { username?: string; firstName?: string; lastName?: string } | undefined;
                        const recipient = viewer?.username ? '@' + viewer.username : [viewer?.firstName, viewer?.lastName].filter(Boolean).join(' ') || String(entry.viewerId ?? 'Unknown recipient');
                        return <li key={id} className="rounded-lg border border-black/10 p-3 dark:border-white/10">
                          <p className="break-words text-sm font-semibold">{recipient}</p>
                          <p className="text-xs text-[color:var(--neu-text-muted)]">{entry.canReshare === true ? 'Can re-share' : 'View only'}</p>
                          {revokeId === id ? <div className="mt-2 space-y-1">
                            <p role="status" className="text-sm">Remove {recipient}’s grant?</p>
                            {revokeError ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{revokeError}</p> : null}
                            <div className="flex flex-wrap gap-2">
                              <button type="button" disabled={saving} className="min-h-9 font-semibold text-rose-700 dark:text-rose-300" onClick={async () => {
                                setRevokeError(null);
                                try {
                                  await onRespond(id, 'REVOKE');
                                  setRevokeId(null);
                                } catch {
                                  setRevokeError('We couldn’t confirm access was revoked. Please try again.');
                                }
                              }}>Confirm revoke</button>
                              <button type="button" disabled={saving} className="min-h-9" onClick={() => setRevokeId(null)}>Cancel</button>
                            </div>
                          </div> : <button type="button" disabled={saving} className="min-h-9 text-sm font-semibold text-rose-700 dark:text-rose-300" aria-label={`Revoke access for ${recipient}`} onClick={() => { setRevokeError(null); setRevokeId(id); }}>Revoke access</button>}
                        </li>;
                      })}
                    </ul>
                  )}
                </section>
            ) : activeTab === 'share' ? (
              <div className="rounded-2xl neu-modal-inset p-4">
                <p className="text-xs uppercase tracking-wide font-semibold text-[color:var(--neu-text-muted)]">
                  Share Rule
                </p>
                <p className="mt-1 text-sm text-[color:var(--neu-text)]">
                  {sharePolicy === 'OWNER_ONLY'
                    ? 'Only you can share directly.'
                    : sharePolicy === 'REQUIRE_PERMISSION'
                      ? 'Re-shares require your approval.'
                      : 'People can re-share according to your policy.'}
                </p>

                <div className="mt-4 space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div ref={dropdownRef} className="relative">
                      <input
                        value={shareTarget}
                        onChange={(event) => { setShareError(null); setShareTarget(event.target.value); }}
                        aria-label="Username or email"
                        aria-invalid={shareError ? true : undefined}
                        aria-describedby={shareError ? shareErrorId : undefined}
                        className="w-full rounded-lg neu-modal-inset px-3 py-2 text-sm text-[color:var(--neu-text)] focus:outline-none focus:ring-1 focus:ring-focus/40"
                        placeholder="Username or email"
                      />
                      
                      {/* Real-time search suggestions dropdown */}
                      {showSuggestionsDropdown && suggestions.length > 0 ? (
                        <div className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-gray-100 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-zinc-950">
                          {suggestions.map((item) => (
                            <button
                              type="button"
                              key={item.id}
                              onClick={() => handleSelectSuggestion(String(item.subtitle).replace(/^@+/, ''))}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-gray-50 dark:hover:bg-white/5"
                            >
                              <div className="h-6 w-6 shrink-0 overflow-hidden rounded-full border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-white/10">
                                {item.imageUrl ? (
                                  <MediaRenderer kind="image" src={item.imageUrl} alt="" fit="cover" className="h-full w-full" />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center font-bold text-[10px] text-gray-400">
                                    {item.title.charAt(0).toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-gray-900 dark:text-white truncate">
                                  {item.title}
                                </p>
                                <p className="text-[10px] text-gray-500 truncate">
                                  @{String(item.subtitle).replace(/^@+/, '')}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {suggestLoading ? (
                        <div className="absolute right-2 top-2.5">
                          <MuseLoader size={14} />
                        </div>
                      ) : null}
                    </div>

                    <input
                      value={shareNote}
                      onChange={(event) => setShareNote(event.target.value)}
                      className="w-full rounded-lg neu-modal-inset px-3 py-2 text-sm text-[color:var(--neu-text)]"
                      placeholder="Optional note"
                    />
                  </div>

                  {shareError ? <p id={shareErrorId} role="alert" className="text-sm text-rose-700 dark:text-rose-300">{shareError}</p> : null}

                  {/* Allow re-share toggle comes BEFORE the button */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-sm text-[color:var(--neu-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={canReshare}
                        onChange={(event) => setCanReshare(event.target.checked)}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-0"
                      />
                      Allow this recipient to re-share.
                    </label>

                    <button
                      type="button"
                      onClick={() => void handleShare()}
                      disabled={saving || !shareTarget.trim()}
                      className="shrink-0 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-5 py-2 disabled:opacity-60 inline-flex items-center justify-center gap-2 transition"
                    >
                      {saving ? <MuseLoader size={16} /> : null}
                      Share fittings
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl neu-modal-inset p-4">
                <p className="text-xs uppercase tracking-wide font-semibold text-[color:var(--neu-text-muted)]">
                  Incoming Share Requests
                </p>
                {incomingPending.length === 0 ? (
                  <p className="text-xs text-[color:var(--neu-text-muted)] mt-2">No pending requests.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {incomingPending.map((entry: any) => (
                      <div
                        key={String(entry.id)}
                        className="rounded-lg neu-modal-inset p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[color:var(--neu-text)] truncate">
                            {(entry.viewer?.username as string) || String(entry.viewerId || 'Unknown user')}
                          </p>
                          <p className="text-[11px] text-[color:var(--neu-text-muted)]">
                            {(entry.note as string) || 'Requested access to re-share your fittings'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void onRespond(String(entry.id), 'APPROVE')}
                            className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] px-2 py-1 font-medium transition"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRespond(String(entry.id), 'REJECT')}
                            className="rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] px-2 py-1 font-medium transition"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </OverlayPortal>
  );
};

export default EndUserSizeFitQuickShareModal;
