/**
 * TrainingPeaks-kompatibilis TCX builder csoportos edzéshez.
 * Sport=Biking, UTC időbélyegek, HeartRateBpm, Cadence, TPX Watts.
 */

export type GroupTcxTrackPoint = {
  time: number;
  power?: number;
  heartRate?: number;
  cadence?: number;
  distanceM?: number;
};

export type GroupTcxWorkout = {
  startedAt: string;
  endedAt?: string;
  durationSec: number;
  track?: GroupTcxTrackPoint[];
  avgPower?: number | null;
  avgHr?: number | null;
  maxPower?: number | null;
  maxHrReached?: number | null;
  kidName?: string | null;
};

function isoUtc(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function buildGroupTcxXml(workout: GroupTcxWorkout): string {
  const start = new Date(workout.startedAt);
  const startIso = isoUtc(start);
  const track = Array.isArray(workout.track) ? workout.track : [];
  const duration = Math.max(0, Math.round(Number(workout.durationSec) || 0));

  let lapDistance = 0;
  const trackPoints = track.map((p) => {
    const t = isoUtc(new Date(start.getTime() + (Number(p.time) || 0) * 1000));
    const hr = Math.max(0, Math.round(Number(p.heartRate) || 0));
    const cad = Math.max(0, Math.round(Number(p.cadence) || 0));
    const watts = Math.max(0, Math.round(Number(p.power) || 0));
    const distance = Math.max(0, Math.round(Number(p.distanceM) || 0));
    if (distance > lapDistance) lapDistance = distance;
    return `
        <Trackpoint>
          <Time>${t}</Time>
          <DistanceMeters>${distance}</DistanceMeters>
          <HeartRateBpm>
            <Value>${hr}</Value>
          </HeartRateBpm>
          <Cadence>${cad}</Cadence>
          <Extensions>
            <ns3:TPX xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
              <ns3:Watts>${watts}</ns3:Watts>
            </ns3:TPX>
          </Extensions>
        </Trackpoint>`;
  }).join('');

  const avgHr = workout.avgHr != null ? Math.round(workout.avgHr) : null;
  const maxHr = workout.maxHrReached != null ? Math.round(workout.maxHrReached) : null;
  const avgPower = workout.avgPower != null ? Math.round(workout.avgPower) : null;
  const maxPower = workout.maxPower != null ? Math.round(workout.maxPower) : null;

  const hrAvgXml = avgHr != null
    ? `\n          <AverageHeartRateBpm><Value>${avgHr}</Value></AverageHeartRateBpm>`
    : '';
  const hrMaxXml = maxHr != null
    ? `\n          <MaximumHeartRateBpm><Value>${maxHr}</Value></MaximumHeartRateBpm>`
    : '';
  const extXml = (avgPower != null || maxPower != null)
    ? `
          <Extensions>
            <ns3:LX xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
              ${avgPower != null ? `<ns3:AvgWatts>${avgPower}</ns3:AvgWatts>` : ''}
              ${maxPower != null ? `<ns3:MaxWatts>${maxPower}</ns3:MaxWatts>` : ''}
            </ns3:LX>
          </Extensions>`
    : '';

  const notes = workout.kidName
    ? `\n      <Notes>Velonizer group training – ${escapeXml(workout.kidName)}</Notes>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase
  xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2 http://www.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd">
  <Activities>
    <Activity Sport="Biking">
      <Id>${startIso}</Id>
      <Lap StartTime="${startIso}">
        <TotalTimeSeconds>${duration}</TotalTimeSeconds>
        <DistanceMeters>${lapDistance}</DistanceMeters>
        <Intensity>Active</Intensity>
        <TriggerMethod>Manual</TriggerMethod>${hrAvgXml}${hrMaxXml}
        <Track>${trackPoints}
        </Track>${extXml}
      </Lap>${notes}
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Minimális store-only ZIP (deflate nélkül) – több TCX egy fájlban. */
export function buildStoreZip(files: Array<{ name: string; content: string }>): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  const u16 = (n: number) => {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, n, true);
    return b;
  };
  const u32 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, true);
    return b;
  };
  const concat = (arrs: Uint8Array[]) => {
    const len = arrs.reduce((a, b) => a + b.length, 0);
    const out = new Uint8Array(len);
    let o = 0;
    for (const a of arrs) { out.set(a, o); o += a.length; }
    return out;
  };

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = enc.encode(f.content);
    const local = concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(data.length),
      u32(data.length),
      u16(nameBytes.length),
      u16(0),
      nameBytes,
      data,
    ]);
    parts.push(local);
    const cen = concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(data.length),
      u32(data.length),
      u16(nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBytes,
    ]);
    central.push(cen);
    offset += local.length;
  }

  const centralDir = concat(central);
  const end = concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralDir.length),
    u32(offset),
    u16(0),
  ]);

  return new Blob([concat([...parts, centralDir, end])], { type: 'application/zip' });
}
