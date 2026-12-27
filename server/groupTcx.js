/** TrainingPeaks-kompatibilis TCX – közös logika a szerveren. */

function isoUtc(d) {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildGroupTcx(workout) {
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

module.exports = { buildGroupTcx };
