import React from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import type { GroupKid } from '../../types/groupTraining';
import { RiderAvatar } from './RiderAvatar';

export const KidSelectCard: React.FC<{
  kid: GroupKid;
  kitIndex: number;
  selected: boolean;
  leader?: boolean;
  onToggle: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}> = ({ kid, kitIndex, selected, leader = false, onToggle, onEdit, onDelete }) => {
  const status = selected ? (leader ? 'AKTÍV' : 'KÉSZEN ÁLL') : 'NINCS KIVÁLASZTVA';

  return (
    <div className="nb-card flex items-center gap-2 p-3">
      <button type="button" onClick={onToggle} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <RiderAvatar kitIndex={kitIndex} look={kid.avatarLook} size={52} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-black">
            {kid.name}{leader && selected ? ' (Vezető)' : ''}
          </div>
          <div className="nb-kicker mt-0.5 text-[#3f3a32]">{status}</div>
        </div>
        <span className={`nb-check ${selected ? 'on' : ''}`} aria-hidden>{selected ? '✓' : ''}</span>
      </button>
      {(onEdit || onDelete) && (
        <div className="flex shrink-0 flex-col gap-1">
          {onEdit && (
            <button type="button" className="rounded-lg p-1" onClick={onEdit} aria-label={`${kid.name} szerkesztése`}>
              <Edit2 className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button type="button" className="rounded-lg p-1" onClick={onDelete} aria-label={`${kid.name} törlése`}>
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
