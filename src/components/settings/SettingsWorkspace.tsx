import React, { useEffect, useId, useRef, useState } from 'react';
import './SettingsWorkspace.css';
import { SettingsSectionHeading } from './SettingsSectionHeading';

type SettingsWorkspaceProps = {
  children: React.ReactNode;
  navigation: (close?: () => void) => React.ReactNode;
  onBack: () => void;
  className?: string;
};

export default function SettingsWorkspace({ children, navigation, onBack, className = '' }: SettingsWorkspaceProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const headingId = useId();
  const railId = useId();

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches && drawerRef.current?.open) drawerRef.current.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const openDrawer = () => {
    const drawer = drawerRef.current;
    if (drawer && !drawer.open) {
      drawer.showModal();
      setDrawerOpen(true);
    }
  };

  const closeDrawer = () => drawerRef.current?.close();

  return (
    <div className={`min-w-0 bg-surface-primary text-theme ${className}`}>
      <div className="mx-auto w-full max-w-[92rem] px-3 pb-20 pt-3 sm:px-6 lg:px-8">
        <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <button type="button" onClick={onBack} className="settings-navigation-button">
              <span aria-hidden="true">←</span> Back
            </button>
            <span className="min-w-0 text-base font-bold sm:text-lg">Settings</span>
          </div>
          <button type="button" ref={launcherRef} aria-controls={drawerId} aria-expanded={drawerOpen}
            aria-haspopup="dialog" onClick={openDrawer} className="settings-navigation-button inline-flex xl:hidden">
            <span aria-hidden="true">☰</span> Menu
          </button>
          <button type="button" aria-controls={railId} aria-expanded={railOpen} onClick={() => setRailOpen((open) => !open)}
            className="settings-navigation-button hidden xl:inline-flex">
            <span aria-hidden="true">☰</span> {railOpen ? 'Hide menu' : 'Show menu'}
          </button>
        </div>
        <div className="settings-workspace-grid" data-rail-open={railOpen}>
          <div id="settings-detail" className="mx-auto w-full min-w-0 max-w-5xl [overflow-wrap:anywhere] [&_h1]:text-xl [&_h2]:text-base md:[&_h1]:text-2xl md:[&_h2]:text-lg">
            {children}
          </div>
          <aside id={railId} aria-label="Settings menu" className="settings-workspace-rail min-w-0 rounded-2xl border border-border/40 bg-surface-primary">
            {railOpen ? navigation() : null}
          </aside>
        </div>
      </div>
      <dialog ref={drawerRef} id={drawerId} aria-labelledby={headingId} className="settings-workspace-drawer bg-surface-primary text-theme"
        onClose={() => {
          setDrawerOpen(false);
          if (launcherRef.current?.getClientRects().length) launcherRef.current.focus();
        }}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border/40 bg-surface-primary px-3 py-2">
          <SettingsSectionHeading id={headingId} className="text-base font-bold">Settings menu</SettingsSectionHeading>
          <button type="button" className="settings-navigation-button" onClick={closeDrawer}>Close</button>
        </div>
        {drawerOpen ? navigation(closeDrawer) : null}
      </dialog>
    </div>
  );
}
