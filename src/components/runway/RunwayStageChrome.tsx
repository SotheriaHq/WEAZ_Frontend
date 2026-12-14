import { preloadSearchPage } from '@/lib/preloadSearch';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';

import type { AppDispatch, RootState } from '@/store';
import { toggleSidebar } from '@/features/uiSlice';
import BrandWordmark from '@/components/brand/BrandWordmark';
import CountBadge from '@/components/navigation/CountBadge';
import { RUNWAY_CHIPS_HEIGHT_PX } from '@/components/navigation/navbarChrome';
import { liquidGlassClasses } from '@/components/ui/LiquidGlass';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { menuIconDef } from '@/components/icons/definitions/menu';
import { searchIconDef } from '@/components/icons/definitions/search';


export const RUNWAY_STAGE_CONTROLS_HEIGHT_PX = 48;

const RUNWAY_STAGE_CHIPS_HEIGHT_PX = RUNWAY_CHIPS_HEIGHT_PX;

const GLYPH_LEGIBILITY = 'drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]';

const RunwayStageChrome: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const unreadCount = useSelector(
    (state: RootState) => state.notifications.unreadCount,
  );

  return (
    <>
      {/*
        One scrim for both rows, not one each.

        The controls and the chips are separate fixed layers, and giving each
        its own gradient stacks two fades over the same photograph — a visible
        seam across the top of the feed. This single layer covers both and
        fades out below them, so the chrome sits in one continuous darkening
        rather than two bands.
      */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-20 sm:hidden"
        style={{
          height: `calc(env(safe-area-inset-top, 0px) + ${
            RUNWAY_STAGE_CONTROLS_HEIGHT_PX + RUNWAY_STAGE_CHIPS_HEIGHT_PX + 36
          }px)`,
          background:
            'linear-gradient(to bottom, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.42) 55%, rgba(0,0,0,0) 100%)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 z-30 flex items-center justify-between px-3 sm:hidden"
        style={{
          top: 'env(safe-area-inset-top, 0px)',
          height: `${RUNWAY_STAGE_CONTROLS_HEIGHT_PX}px`,
        }}
      >
      {/* One surface: the control and the identity it belongs to. */}
      <div className={`pointer-events-auto relative ${GLYPH_LEGIBILITY}`}>
        <button
          type="button"
          onClick={() => dispatch(toggleSidebar())}
          className={liquidGlassClasses({
            intensity: 'subtle',
            tone: 'stage',
            shape: 'pill',
            interactive: true,
            className: 'flex h-10 items-center gap-2 pl-3 pr-3.5 text-white focus-visible:outline-none',
          })}
          aria-label={
            unreadCount > 0
              ? `Open menu, ${unreadCount} unread notifications`
              : 'Open menu'
          }
        >
          {/* The same marker the navbar and the sidebar use. This drew ☰
              (U+2630) before — a CJK trigram whose weight and baseline are
              whatever the system font decides, so it sat differently on every
              device and matched nothing else in the product. */}
          <span aria-hidden="true" className="inline-flex items-center leading-none">
            <AruIconGlyph def={menuIconDef} size={18} theme="dark" />
          </span>
          {/*
            The mark AND the word. It rendered the word alone on width grounds,
            which made this the one surface in the product where the brand had
            no mark at all — on the route whose whole job is showing pictures.
            22px of lockup is affordable; the centre of the frame is still clear.
          */}
          <span className="relative inline-flex items-center">
            <BrandWordmark
              logoSize={22}
              showName
              className="gap-1.5"
            />
            {unreadCount > 0 && (
              <CountBadge
                count={unreadCount}
                placement="inline"
                className="ml-1 -mt-1 self-start"
              />
            )}
          </span>
        </button>
      </div>

      {/*
        Search stays on this route rather than moving to Market only.

        Looking for a designer is a Runway-native intent — you see a look and
        want more from whoever made it — so sending the reader to another
        surface to start that search breaks the thread they are already
        pulling on.
      */}
      <button
        type="button"
        onClick={() => navigate('/search')}
        onPointerDown={preloadSearchPage}
        onPointerEnter={preloadSearchPage}
        onFocus={preloadSearchPage}
        className={liquidGlassClasses({
          intensity: 'subtle',
          tone: 'stage',
          shape: 'circle',
          interactive: true,
          className: `pointer-events-auto flex h-10 w-10 items-center justify-center text-white focus-visible:outline-none ${GLYPH_LEGIBILITY}`,
        })}
        aria-label="Search"
      >
        <span aria-hidden="true" className="inline-flex items-center leading-none">
          <AruIconGlyph def={searchIconDef} size={18} theme="dark" />
        </span>
        </button>
      </div>
    </>
  );
};

export default RunwayStageChrome;
