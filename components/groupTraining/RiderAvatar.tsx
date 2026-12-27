import React, { useEffect, useState } from 'react';
import { kitForIndex, type RiderKit } from './celShadedCyclist3d';
import { riderSnapshot, subscribeRiderSnapshots } from './riderAvatarCache';
import { kitForRider, lookKey } from '../../utils/riderLook';

export const RiderAvatar: React.FC<{
  kitIndex: number;
  look?: unknown;
  size?: number;
  large?: boolean;
}> = ({ kitIndex, look, size = 72, large = false }) => {
  const kit: RiderKit = look ? kitForRider(look, kitIndex) : kitForIndex(kitIndex);
  const key = lookKey(kit);
  const [src, setSrc] = useState<string | null>(() => riderSnapshot(kit));

  useEffect(() => {
    setSrc(riderSnapshot(kit));
    return subscribeRiderSnapshots(() => setSrc(riderSnapshot(kit)));
    // kit is derived from key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (large) {
    return (
      <div className="relative flex h-full w-full items-end justify-center" aria-hidden>
        {src ? (
          <img src={src} alt="" className="h-full w-full object-contain object-bottom" />
        ) : (
          <div className="mb-8 h-24 w-24 rounded-full border-[3px] border-black" style={{ background: kit.frame }} />
        )}
      </div>
    );
  }

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-xl border-[3px] border-black"
      style={{ width: size, height: size, background: kit.jersey }}
      aria-hidden
    >
      {src ? (
        <img src={src} alt="" className="h-full w-full object-contain" />
      ) : (
        <div className="absolute inset-2 rounded-full" style={{ background: kit.frame }} />
      )}
      <span
        className="absolute bottom-1 right-1 h-3 w-3 rounded-full border border-black/30"
        style={{ background: kit.frame }}
        title="Bringaszín"
      />
    </div>
  );
};
