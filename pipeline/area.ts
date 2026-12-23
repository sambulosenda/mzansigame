/** The one place that says which part of the city is built. */
import { TERRAIN } from '../src/shared/terrain'

export const RAW_DIR = 'data/raw'

export const AREA = {
  overtureRelease: '2026-12-16.0',
  /** Long Street, Greenmarket Square and the edge of Bo-Kaap. */
  playable: { west: 18.4115, south: -33.931, east: 18.4245, north: -33.9165 },
  /** City Bowl, drawn as plain blocks. */
  backdrop: { west: 18.395, south: -33.945, east: 18.44, north: -33.905 },
  /** Table Mountain, Devil's Peak, Lion's Head and Signal Hill. */
  terrain: TERRAIN,
  rasters: {
    /** Google Open Buildings 2.5D Temporal, June 2023. */
    googleHeights: ['tile_07Q_SdqSu7A', 'tile_YXZLSCPCEYo'].map((tile) =>
      `https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/1dcc4_2023_06_30/${tile}.tif`),
    /** Copernicus GLO-30 surface model. */
    terrain: 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S34_00_E018_00_DEM/Copernicus_DSM_COG_10_S34_00_E018_00_DEM.tif',
    /** Cloudless Sentinel-2 pass, 19 January 2026. */
    aerial: 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/34/H/BH/2026/1/S2B_34HBH_20260119_0_L2A/TCI.tif',
  },
  /** City of Cape Town 2D Building Footprints Low Detail, with heights from the 2023 laser survey. */
  cityHeights: 'https://citymaps.capetown.gov.za/agsext/rest/services/Theme_Based/ODP_SPLIT_12/MapServer/11/query',
  /** Poly Haven sky (CC0). */
  sky: 'kloofendal_48d_partly_cloudy_puresky',
}

export { toLonLat, toWorld } from '../src/shared/projection'
export type { Pt } from '../src/shared/geometry'
