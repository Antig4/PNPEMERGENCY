import React, { useEffect, useState } from 'react';
import { ImageOff, VideoOff } from 'lucide-react';
import { isLocalDeviceUri, isViewableWebEvidenceUrl } from '../utils/evidence';

interface SafeEvidenceImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  compact?: boolean;
}

export const SafeEvidenceImage: React.FC<SafeEvidenceImageProps> = ({
  src,
  alt,
  className = 'w-full h-36 object-cover',
  compact = false,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const canDisplay = isViewableWebEvidenceUrl(src) && !hasError;

  if (canDisplay && src) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        onError={() => setHasError(true)}
      />
    );
  }

  const localOnly = isLocalDeviceUri(src);

  return (
    <div
      className={`w-full ${
        compact ? 'h-36' : 'min-h-[160px] py-6'
      } flex flex-col items-center justify-center gap-1.5 bg-slate-900/90 px-4 text-center`}
    >
      <ImageOff className="w-6 h-6 text-amber-400/90" />
      <p className="text-xs font-semibold text-slate-300">
        Evidence photo unavailable
      </p>
      <p className="text-[11px] text-slate-500 max-w-xs leading-snug">
        {localOnly
          ? 'Saved only on reporter device before server upload sync.'
          : 'The image file could not be loaded from the server.'}
      </p>
    </div>
  );
};

interface SafeEvidenceVideoProps {
  src?: string | null;
  className?: string;
  controls?: boolean;
  autoPlay?: boolean;
  compact?: boolean;
}

export const SafeEvidenceVideo: React.FC<SafeEvidenceVideoProps> = ({
  src,
  className = 'w-full h-36 object-cover',
  controls = false,
  autoPlay = false,
  compact = false,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const canDisplay = isViewableWebEvidenceUrl(src) && !hasError;

  if (canDisplay && src) {
    return (
      <video
        src={src}
        className={className}
        controls={controls}
        autoPlay={autoPlay}
        muted={!controls}
        playsInline
        preload="metadata"
        onError={() => setHasError(true)}
      />
    );
  }

  const localOnly = isLocalDeviceUri(src);

  return (
    <div
      className={`w-full ${
        compact ? 'h-36' : 'min-h-[200px] py-8'
      } flex flex-col items-center justify-center gap-1.5 bg-slate-900/90 px-4 text-center`}
    >
      <VideoOff className="w-6 h-6 text-amber-400/90" />
      <p className="text-xs font-semibold text-slate-300">
        Evidence video unavailable
      </p>
      <p className="text-[11px] text-slate-500 max-w-xs leading-snug">
        {localOnly
          ? 'Saved only on reporter device before server upload sync.'
          : 'The video file could not be loaded from the server.'}
      </p>
    </div>
  );
};
