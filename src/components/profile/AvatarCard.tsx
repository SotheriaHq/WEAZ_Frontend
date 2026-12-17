import React from 'react';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { profileCameraGlyph } from '@/components/icons/profileActionGlyphs';
import DefaultAvatar from '../DefaultAvatar';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import ImageWithFallback from '../ImageWithFallback';

interface AvatarCardProps {
  src?: string | null;
  fileId?: string | null;
  name?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  editable?: boolean;
  onEdit?: () => void;
  loading?: boolean;
  className?: string;
  onClick?: () => void;
  fallbackInitials?: string; // optional initials to display when image fails
}

const sizeMap: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-20 h-20',
  md: 'w-28 h-28',
  lg: 'w-[7.2rem] h-[7.2rem] sm:w-36 sm:h-36 md:w-44 md:h-44 lg:w-52 lg:h-52',
};

const AvatarCard: React.FC<AvatarCardProps> = ({
  src,
  fileId,
  name,
  alt = 'Profile image',
  size = 'md',
  editable = false,
  onEdit,
  loading = false,
  className = '',
  onClick,
  fallbackInitials,
}) => {
  const clickable = typeof onClick === 'function';

  const handleKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (!clickable || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl ${sizeMap[size]} ${className} ${clickable ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300' : ''}`}
      onClick={onClick}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={handleKeyDown}
    >
      {src || fileId ? (
        <ImageWithFallback
          src={src}
          fileId={fileId}
          alt={alt}
          fit="cover"
          containerClassName="w-full h-full bg-gray-100 dark:bg-white/10"
          rounded="xl"
          fallbackName={fallbackInitials ?? name ?? undefined}
          maxHeightClassName="max-h-full"
          keepPreviousOnReload
        />
      ) : (
        <DefaultAvatar name={fallbackInitials ?? name ?? alt ?? 'User'} className="w-full h-full" />
      )}

      {/* Only show the spinner for explicit external operations (e.g. upload in progress),
          not for the image load itself — ImageWithFallback handles that with its shimmer. */}
      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 backdrop-blur-sm">
          <MuseLoader size={44} />
        </div>
      )}

      {editable && (
        <button
          aria-label="Edit profile photo"
          onClick={(event) => {
            event.stopPropagation();
            onEdit?.();
          }}
          className="absolute right-2 bottom-2 z-30 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-transparent transition-transform enabled:motion-safe:hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-300 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={loading}
          type="button"
        >
          <AruIconGlyph def={profileCameraGlyph} size={28} active />
        </button>
      )}
    </div>
  );
};

export default AvatarCard;
