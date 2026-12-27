/** Meghívott gyerek alap belépése: név → e-mail és jelszó. */
export function athleteLoginFromName(name: string): { email: string; password: string } {
  const trimmed = String(name || '').trim();
  const slug = trimmed
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '') || 'sportolo';
  return {
    email: `${slug}@rideolizer.local`,
    password: `Ride4Life${trimmed}`,
  };
}
