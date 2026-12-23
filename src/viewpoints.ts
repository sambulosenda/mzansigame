/** The ten fixed spots each release is compared at. Yaw 0 looks north, turning clockwise. */
export type Viewpoint = { name: string; on: string; lon: number; lat: number; yaw: number; pitch?: number }

export const VIEWPOINTS: Viewpoint[] = [
  { name: 'Top of Long Street, to Table Mountain and Lion’s Head', on: 'Long Street', lon: 18.41438, lat: -33.92675, yaw: 208, pitch: -0.08 },
  { name: 'Long Street at Church Street, uphill', on: 'Long Street', lon: 18.41875, lat: -33.92281, yaw: 222 },
  { name: 'Long Street at Bloem Street, uphill', on: 'Long Street', lon: 18.4157, lat: -33.9256, yaw: 215 },
  { name: 'Long Street near the Baths, downhill', on: 'Long Street', lon: 18.4148, lat: -33.92642, yaw: 48 },
  { name: 'Long Street at Strand Street, uphill', on: 'Long Street', lon: 18.42115, lat: -33.92062, yaw: 222 },
  { name: 'Greenmarket Square', on: 'Greenmarket Square', lon: 18.41988, lat: -33.9224, yaw: 150 },
  { name: 'Wale Street, up into Bo-Kaap', on: 'Wale Street', lon: 18.41568, lat: -33.9219, yaw: 296 },
  { name: 'Chiappini Street, Bo-Kaap, to Table Mountain', on: 'Chiappini Street', lon: 18.41446, lat: -33.92076, yaw: 190, pitch: -0.08 },
  { name: 'Rose Street, Bo-Kaap', on: 'Rose Street', lon: 18.41513, lat: -33.92123, yaw: 200, pitch: -0.08 },
  { name: 'Wale Street, to Table Mountain', on: 'Wale Street', lon: 18.41989, lat: -33.92477, yaw: 194, pitch: -0.08 },
]
/** Where a new player lands. */
export const START = VIEWPOINTS[2]
