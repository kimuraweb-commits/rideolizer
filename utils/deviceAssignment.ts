/** Egy eszköz egyszerre csak egy sportolóhoz tartozhat. */
export function assignExclusiveDevice<T>(
  slots: T[],
  slotId: string,
  idKey: keyof T,
  field: keyof T,
  deviceId: string
): T[] {
  return slots.map((slot) => {
    if (slot[idKey] === slotId) {
      return { ...slot, [field]: deviceId || undefined };
    }
    if (deviceId && slot[field] === deviceId) {
      return { ...slot, [field]: undefined };
    }
    return slot;
  });
}

export function devicesAvailableForSlot<T extends { id: string }>(
  devices: T[],
  assignedIds: Array<string | undefined>,
  currentId?: string
): T[] {
  const taken = new Set(assignedIds.filter((id) => id && id !== currentId));
  return devices.filter((d) => !taken.has(d.id));
}
