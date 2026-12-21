import { forwardRef, useEffect, useRef, useState } from 'react';
import { QRCode } from 'react-qrcode-logo';
import { useCurrentTheme } from '@/hooks/useCurrentTheme';
import { resolveQrLogo, type QrLogoSource } from '@/utils/qrLogoResolver';
import { drawQrCenterLabel } from '@/utils/qrCenterLabel';

export interface BrandedQRCodeProps {
  value: string;
  logo?: QrLogoSource | null;
  previewSize?: number;
  exportSize?: number;
  className?: string;
  username?: string | null;
  compactProfile?: boolean;
}

const WIEZ_FG_COLOR = '#6d28d9'; // purple-700
const WIEZ_EYE_COLOR = '#4f46e5'; // indigo-600

export const BrandedQRCode = forwardRef<HTMLDivElement, BrandedQRCodeProps>(
  (
    { value, logo, previewSize = 236, exportSize = 960, className, username, compactProfile = false },
    ref,
  ) => {
    const theme = useCurrentTheme();
    const [logoUrl, setLogoUrl] = useState<string | null>(null);
    const hostRef = useRef<HTMLDivElement | null>(null);

    const normalizedUsername = username?.trim().replace(/^@+/, '');
    const handle = normalizedUsername ? `@${normalizedUsername}` : null;
    const centerHandle = !compactProfile || /^[\x20-\x7e]{1,58}$/.test(value) ? handle : null;

    const wantsLogo = !handle && Boolean(logo);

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
      if (!canvas || !centerHandle) return;
      drawQrCenterLabel(canvas, centerHandle, { fgColor, bgColor }, compactProfile);
    }, [centerHandle, compactProfile, value, fgColor, bgColor, eyeColor, exportSize, logoUrl]);

    const setRefs = (node: HTMLDivElement | null) => {
      hostRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };

    const minimumModules = centerHandle
      ? (value.length > 34 ? 29 : value.length > 17 ? 25 : 21)
      : (value.length > 63 ? 29 : value.length > 34 ? 25 : 21);

    return (
      <div
        ref={setRefs}
        className={className}
        data-theme={theme}
        role={compactProfile ? 'img' : undefined}
        aria-label={compactProfile ? (handle ? `QR code for ${handle}` : 'Profile QR code') : undefined}
        style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}
      >
        <QRCode
          key={compactProfile ? centerHandle ?? 'profile' : undefined}
          value={value}
          size={exportSize}
          ecLevel={compactProfile && centerHandle ? 'H' : logoUrl || centerHandle ? 'Q' : 'M'}
          quietZone={compactProfile ? Math.ceil(exportSize * 4 / minimumModules) : 12}
          qrStyle={compactProfile ? 'squares' : 'dots'}
          bgColor={bgColor}
          fgColor={fgColor}
          eyeColor={compactProfile ? fgColor : eyeColor}
          logoImage={logoUrl || undefined}
          logoWidth={logoUrl ? exportSize * 0.18 : undefined}
          logoHeight={logoUrl ? exportSize * 0.18 : undefined}
          logoPadding={logoUrl ? Math.max(8, Math.round(exportSize * 0.02)) : undefined}
          removeQrCodeBehindLogo={Boolean(logoUrl)}
          style={{
            width: previewSize,
            height: compactProfile ? 'auto' : previewSize,
            maxWidth: '100%',
            display: 'block',
          }}
        />
      </div>
    );
  },
);

BrandedQRCode.displayName = 'BrandedQRCode';

export default BrandedQRCode;
