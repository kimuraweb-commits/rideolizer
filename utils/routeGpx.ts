import type { GpxRoute } from './parsers/gpxRouteParser';

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Helyi, már feldolgozott pályából GPX, ha a szerverre kell menteni. */
export function gpxFromRoute(route: GpxRoute): string {
  const points = route.points.map((point) => (
    `      <trkpt lat="${point.lat}" lon="${point.lon}"><ele>${point.eleM}</ele></trkpt>`
  )).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Rideolizer">
  <trk>
    <name>${escapeXml(route.name)}</name>
    <trkseg>
${points}
    </trkseg>
  </trk>
</gpx>
`;
}
