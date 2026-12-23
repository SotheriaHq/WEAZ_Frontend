import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SettingsSectionHeading } from './SettingsSectionHeading';
import './SettingsWorkspace.css';

type SettingsWorkspaceProps = {
  children: React.ReactNode;
  navigation: (close?: () => void) => React.ReactNode;
  onBack: () => void;
  className?: string;
  menuRequest?: number;
  openMenuOnEntry?: boolean;
};

export default function SettingsWorkspace({ children, navigation, onBack, className = '', menuRequest = 0, openMenuOnEntry }: SettingsWorkspaceProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [chromeSlot, setChromeSlot] = useState<HTMLElement | null>(null);
  const swipe = useRef<{ x: number; y: number; pointerId: number; horizontal: boolean } | null>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const suppressClick = useRef(false);
  const previousRequest = useRef(0);
  const drawerId = useId();
  const headingId = useId();
  const railId = useId();

  useEffect(() => {
    setChromeSlot(document.getElementById('settings-navbar-controls'));
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches && drawerRef.current?.open) drawerRef.current.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      clearTimeout(closeTimer.current);
    };
  }, []);

  const openDrawer = useCallback(() => {
    const drawer = drawerRef.current;
    if (drawer && !drawer.open) {
      setDragOffset(0);
      setClosing(false);
      suppressClick.current = false;
      drawer.showModal();
      setDrawerOpen(true);
    }
  }, []);

  const showMenu = useCallback(() => {
    if (window.matchMedia('(min-width: 64rem)').matches) setRailOpen(true);
    else openDrawer();
  }, [openDrawer]);

  useEffect(() => {
    if (!openMenuOnEntry && menuRequest === previousRequest.current) return;
    previousRequest.current = menuRequest;
    showMenu();
  }, [menuRequest, openMenuOnEntry, showMenu]);

  const closeDrawer = useCallback((animate = false) => {
    if (!drawerRef.current?.open) return;
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      drawerRef.current.close();
      return;
    }
    setClosing(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => drawerRef.current?.close(), 180);
  }, []);

  const controls = (
    <div className="flex min-w-0 items-center gap-1">
      <button type="button" aria-label="Back from this Settings page" onClick={onBack} className="settings-navigation-button" title="Back">
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 6-6 6 6 6"/></svg>
      </button>
      <button type="button" ref={launcherRef} aria-label="Open Settings sections" aria-controls={drawerId} aria-expanded={drawerOpen}
        aria-haspopup="dialog" onClick={openDrawer} className="settings-navigation-button settings-mobile-launcher" title="Settings sections">
        <SettingsRailGlyph open={drawerOpen} />
      </button>
      <button type="button" aria-label={railOpen ? 'Hide Settings sections' : 'Show Settings sections'}
        aria-controls={railId} aria-expanded={railOpen} onClick={() => setRailOpen((open) => !open)}
        className="settings-navigation-button settings-desktop-launcher" title={railOpen ? 'Hide Settings sections' : 'Show Settings sections'}>
        <SettingsRailGlyph open={railOpen} />
      </button>
    </div>
  );

  return (
    <div className={`min-w-0 bg-surface-primary text-theme ${className}`}>
      <div className="mx-auto w-full max-w-[92rem] px-3 pb-20 pt-3 sm:px-6 lg:px-8">
        {chromeSlot ? createPortal(controls, chromeSlot) : <div className="mb-2 flex justify-end">{controls}</div>}
        <div className="settings-workspace-grid" data-rail-open={railOpen}>
          <div id="settings-detail" className="mx-auto w-full min-w-0 max-w-5xl [overflow-wrap:anywhere] [&_h1]:text-xl [&_h2]:text-base md:[&_h1]:text-2xl md:[&_h2]:text-lg">
            {children}
          </div>
          <aside id={railId} aria-label="Settings menu" className="settings-workspace-rail min-w-0 rounded-2xl border border-border/40 bg-surface-primary">
            {railOpen ? navigation() : null}
          </aside>
        </div>
      </div>
      <dialog ref={drawerRef} id={drawerId} aria-labelledby={headingId} data-closing={closing} data-dragging={dragOffset > 0}
        style={{ '--settings-drawer-offset': `${dragOffset}px` } as React.CSSProperties}
        className="settings-workspace-drawer bg-surface-primary text-theme"
        onCancel={(event) => { event.preventDefault(); closeDrawer(true); }}
        onClick={(event) => {
          if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) closeDrawer(true);
        }}
        onClickCapture={(event) => {
          if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; }
        }}
        onPointerDown={(event) => {
          if (event.pointerType !== 'touch' || closing) return;
          swipe.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, horizontal: false };
        }}
        onPointerMove={(event) => {
          const start = swipe.current;
          if (!start || event.pointerId !== start.pointerId) return;
          const dx = event.clientX - start.x;
          const dy = Math.abs(event.clientY - start.y);
          if (!start.horizontal && dy > 12 && dy > Math.abs(dx)) { swipe.current = null; return; }
          if (!start.horizontal && dx > 9 && dx > dy * 1.4) {
            start.horizontal = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          if (start.horizontal) setDragOffset(Math.max(0, dx));
        }}
        onPointerUp={(event) => {
          const start = swipe.current;
          if (!start || event.pointerId !== start.pointerId) return;
          swipe.current = null;
          if (!start.horizontal) return;
          suppressClick.current = true;
          if (event.clientX - start.x >= Math.min(76, event.currentTarget.clientWidth * 0.24)) closeDrawer(true);
          else { setDragOffset(0); setTimeout(() => { suppressClick.current = false; }, 0); }
        }}
        onPointerCancel={() => { swipe.current = null; setDragOffset(0); }}
        onClose={() => {
          clearTimeout(closeTimer.current);
          swipe.current = null;
          setDrawerOpen(false);
          setClosing(false);
          setDragOffset(0);
          if (launcherRef.current?.getClientRects().length) launcherRef.current.focus();
        }}>
        <div className="sticky top-0 z-10 flex min-w-0 items-center justify-between gap-1 border-b border-border/40 bg-surface-primary px-2 py-1">
          <SettingsSectionHeading id={headingId} className="text-base font-bold">Settings sections</SettingsSectionHeading>
          <button type="button" aria-label="Close Settings sections" title="Close" className="settings-navigation-button" onClick={() => closeDrawer(true)}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {drawerOpen ? navigation(() => closeDrawer()) : null}
      </dialog>
    </div>
  );
}

function SettingsRailGlyph({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <rect x="3" y="5" height="14" width="18" rx="3" />
      <path d="M14 5v14" />
      {open ? <path d="M17 9h2m-2 3h2m-2 3h2" /> : <path d="m10 9-3 3 3 3" />}
    </svg>
  );
}
