import React, { useState } from 'react';
import { IMAGE_ASSETS } from '../utils/format';

interface TrainImageProps {
  imageKey: 'hero' | 'coastal' | 'terminal' | 'executive' | 'sleeper';
  alt: string;
  className?: string;
}

export const TrainImage: React.FC<TrainImageProps> = ({ imageKey, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#0B1F3A] via-[#122E54] to-[#1E40AF] text-white/80 text-sm font-medium ${className}`}
        role="img"
        aria-label={alt}
      >
        <span>RailReserve</span>
      </div>
    );
  }

  return (
    <img
      src={IMAGE_ASSETS[imageKey] || IMAGE_ASSETS.coastal}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
