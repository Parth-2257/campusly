import { useEffect, useState } from 'react';
import { fetchProtectedImageUrl } from '../../lib/api';

interface ProtectedImageProps {
  apiPath: string;
  alt: string;
  className?: string;
}

export default function ProtectedImage({ apiPath, alt, className = '' }: ProtectedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const normalized = apiPath.startsWith('/api/v1') ? apiPath.slice('/api/v1'.length) : apiPath;

    fetchProtectedImageUrl(normalized)
      .then((url) => {
        createdUrl = url;
        if (active) setObjectUrl(url);
        else URL.revokeObjectURL(url);
      })
      .catch(() => {
        if (active) setObjectUrl(null);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [apiPath]);

  if (!objectUrl) {
    return (
      <div
        className={`animate-pulse bg-slate-200 dark:bg-slate-800 ${className}`}
        aria-label={alt}
      />
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
