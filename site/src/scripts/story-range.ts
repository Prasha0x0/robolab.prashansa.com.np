export function rangeReading(row: Record<string, string>, direction: string) {
  const reading = row['tof_' + direction + '_m'];
  if (reading) return reading + ' m';
  const status = row['tof_' + direction + '_status'];
  return status ? status.replaceAll('_', ' ') : 'No reading';
}
