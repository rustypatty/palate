import { useState } from 'react';
import { usePhotoUrl } from '../hooks';
import { shownPhoto } from '../lib/image';
import type { DrawnWine } from '../lib/drawnBottle';
import type { Photo } from '../types';
import { DrawnBottle } from './DrawnBottle';
import { useTrimmedPhoto } from './useTrimmedPhoto';

export { BottlePlaceholder, BottleSilhouette } from './BottleSilhouette';
import { BottlePlaceholder } from './BottleSilhouette';

export function BottleGlyph({ size = 13 }: { size?: number }) {
  return (
    <svg width={size * 0.42} height={size} viewBox="0 0 30 100" fill="currentColor" aria-hidden="true">
      <path d="M11 2h8v22c0 4 7 9 7 20v50a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V44c0-11 7-16 7-20V2z" />
    </svg>
  );
}

/** The wine, drawn, when there's no photo; the plain silhouette when the wine isn't known. */
function Fallback({ wine }: { wine?: DrawnWine }) {
  if (!wine) return <BottlePlaceholder />;
  return (
    <div className="bottle-placeholder drawn" aria-hidden="true">
      <DrawnBottle wine={wine} />
    </div>
  );
}

/** A full bottle, letterboxed inside its tile (never cropped). */
export function BottleImage({
  photo: given,
  alt,
  eager = false,
  wine,
}: {
  photo: Photo | null | undefined;
  alt: string;
  eager?: boolean;
  /** The wine this is: drawn when there's no photo, and its approved photo is always shown. */
  wine?: DrawnWine & { photoLocked?: boolean };
}) {
  // Camera photos don't show unless you approved them: the drawn bottle stands in.
  const photo = shownPhoto(given, wine?.photoLocked);
  const original = usePhotoUrl(photo);
  const url = useTrimmedPhoto(original, eager);
  const [failed, setFailed] = useState<string | null>(null);
  if (!photo) return <Fallback wine={wine} />;
  if (!url) return null; // on-device photo still loading, or being trimmed
  if (failed === url) return <Fallback wine={wine} />;
  return (
    <img
      className="bottle"
      src={url}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setFailed(url)}
    />
  );
}
