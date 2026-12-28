/** "Chrome on Windows" for a device, from its own name or its browser details. */
export const describeDevice = (
  name: string | null | undefined,
  userAgent: string | null | undefined,
  fallback = 'Unknown device',
): string => {
  const label = String(name ?? '').trim();
  if (label) return label;

  const agent = String(userAgent ?? '').toLowerCase();
  if (!agent) return fallback;

  const browser = /edg(?:a|ios)?\//.test(agent) ? 'Edge'
    : /opr\/|opera/.test(agent) ? 'Opera'
      : /samsungbrowser\//.test(agent) ? 'Samsung Internet'
        : /firefox\/|fxios\//.test(agent) ? 'Firefox'
          : /chrome\/|crios\//.test(agent) ? 'Chrome'
            : /safari\//.test(agent) ? 'Safari'
              : /okhttp\//.test(agent) ? 'ARU app'
                : null;
  const system = /android|okhttp\//.test(agent) ? 'Android'
    : /iphone/.test(agent) ? 'iPhone'
      : /ipad/.test(agent) ? 'iPad'
        : /windows/.test(agent) ? 'Windows'
          : /mac os|macintosh/.test(agent) ? 'Mac'
            : /linux/.test(agent) ? 'Linux'
              : null;

  if (browser && system) return `${browser} on ${system}`;
  return browser ?? (system ? `${system} device` : fallback);
};
