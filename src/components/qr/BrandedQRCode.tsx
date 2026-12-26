import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { QRCode } from 'react-qrcode-logo';
import { useCurrentTheme } from '@/hooks/useCurrentTheme';
import { resolveQrLogo, type QrLogoSource } from '@/utils/qrLogoResolver';
import { drawQrCenterLabel } from '@/utils/qrCenterLabel';
import { buildProfileQrArtwork, buildProfileQrWithUsername, drawProfileQrArtwork, profileLabelFont } from '@/utils/profileQrArtwork';

export interface BrandedQRCodeProps {
  value: string;
  logo?: QrLogoSource | null;
  previewSize?: number;
  exportSize?: number;
  className?: string;
  username?: string | null;
  compactProfile?: boolean;
  usernameInside?: boolean;
}

const measureLabel = (text: string, fontSize: number) => {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return Number.POSITIVE_INFINITY;
  context.font = profileLabelFont(100);
  return context.measureText(text).width * fontSize / 100;
};

const WIEZ_FG_COLOR = '#6d28d9'; // purple-700
const WIEZ_EYE_COLOR = '#4f46e5'; // indigo-600

export const BrandedQRCode = forwardRef<HTMLDivElement, BrandedQRCodeProps>(
  (
    { value, logo, previewSize = 236, exportSize = 960, className, username, compactProfile = false, usernameInside = false },
    ref,
  ) => {
    const theme = useCurrentTheme();
    const [logoUrl, setLogoUrl] = useState<string | null>(null);
    const hostRef = useRef<HTMLDivElement | null>(null);

    const normalizedUsername = username?.trim().replace(/^@+/, '');
    const handle = normalizedUsername ? `@${normalizedUsername}` : null;
    const centerHandle = compactProfile ? null : handle;
    const profileArtwork = useMemo(() => {
      if (!compactProfile || !value) return null;
      try {
        return usernameInside && handle
          ? buildProfileQrWithUsername(value, handle, previewSize, measureLabel)
          : buildProfileQrArtwork(value, handle, previewSize);
      } catch { return null; }
    }, [compactProfile, usernameInside, value, handle, previewSize]);

    const wantsLogo = !compactProfile && !handle && Boolean(logo);

    useEffect(() => {
      if (!wantsLogo) {
        setLogoUrl(null);
        return;
      }

      let active = true;
      void (async () => {
        const resolved = await resolveQrLogo(logo);
        if (active) setLogoUrl(resolved.url);
      })();
      return () => {
        active = false;
      };
    }, [logo, wantsLogo]);

    const darkMode = !compactProfile && theme === 'dark';
    const fgColor = darkMode ? '#c4b5fd' : WIEZ_FG_COLOR; // purple-300 in dark, purple-700 in light
    const bgColor = darkMode ? '#18181b' : '#ffffff'; // zinc-900 in dark
    const eyeColor = darkMode ? '#a78bfa' : WIEZ_EYE_COLOR;

    useEffect(() => {
      const canvas = hostRef.current?.querySelector('canvas');
      if (!canvas) return;
      if (compactProfile && profileArtwork) {
        drawProfileQrArtwork(canvas, profileArtwork, exportSize, WIEZ_FG_COLOR);
        return;
      }
      if (centerHandle) drawQrCenterLabel(canvas, centerHandle, { fgColor, bgColor }, false);
    }, [centerHandle, compactProfile, value, fgColor, bgColor, eyeColor, exportSize, logoUrl, profileArtwork]);

    const setRefs = (node: HTMLDivElement | null) => {
      hostRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };


    return (
      <div
        ref={setRefs}
        className={className}
        data-theme={theme}
        role={compactProfile ? 'img' : undefined}
        aria-label={compactProfile ? (profileArtwork ? (handle ? `QR code for ${handle}` : 'Profile QR code') : 'QR code unavailable') : undefined}
        style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}
      >
        {compactProfile ? (
          <>
            {profileArtwork ? (
              <canvas width={exportSize} height={exportSize} style={{ width: previewSize, height: 'auto', maxWidth: '100%', display: 'block' }} />
            ) : <p className="text-sm text-theme-secondary">QR code unavailable</p>}
            {handle && !usernameInside && !profileArtwork?.center ? <p className="mt-1 text-center text-sm font-semibold text-theme">{handle}</p> : null}
          </>
        ) : <QRCode
          value={value}
          size={exportSize}
          ecLevel={logoUrl || centerHandle ? 'Q' : 'M'}
          quietZone={12}
          qrStyle="dots"
          bgColor={bgColor}
          fgColor={fgColor}
          eyeColor={eyeColor}
          logoImage={logoUrl || undefined}
          logoWidth={logoUrl ? exportSize * 0.18 : undefined}
          logoHeight={logoUrl ? exportSize * 0.18 : undefined}
          logoPadding={logoUrl ? Math.max(8, Math.round(exportSize * 0.02)) : undefined}
          removeQrCodeBehindLogo={Boolean(logoUrl)}
          style={{
            width: previewSize,
            height: previewSize,
            maxWidth: '100%',
            display: 'block',
          }}
        />}
      </div>
    );
  },
);

BrandedQRCode.displayName = 'BrandedQRCode';

export default BrandedQRCode;
