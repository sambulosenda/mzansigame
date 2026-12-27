/** The one place that says which part of the city is built. */
import { COAST_VIEW, MOUNTAIN_HORIZON, MOUNTAIN_VIEW, TERRAIN } from '../src/shared/terrain'

/** `PLACE=seapoint` before a pipeline command works on the Sea Point Promenade instead of the city centre, `PLACE=mountain` on the top of Table Mountain, and `PLACE=coast` on Chapman's Peak Drive. */
export const PLACE = process.env.PLACE === 'seapoint' || process.env.PLACE === 'mountain' || process.env.PLACE === 'coast' ? process.env.PLACE : 'city'
export const RAW_DIR = PLACE === 'city' ? 'data/raw' : `data/raw-${PLACE}`

const BOXES = {
  city: {
    /** Long Street, Greenmarket Square and the edge of Bo-Kaap. */
    playable: { west: 18.4115, south: -33.931, east: 18.4245, north: -33.9165 },
    /** City Bowl, drawn as plain blocks. */
    backdrop: { west: 18.395, south: -33.945, east: 18.44, north: -33.905 },
  },
  seapoint: {
    /** Beach Road and the promenade, from the Pavilion pool to Rocklands Beach. */
    playable: { west: 18.378, south: -33.9205, east: 18.396, north: -33.904 },
    /** The rest of Sea Point and Green Point, up to the slope of Signal Hill. */
    backdrop: { west: 18.372, south: -33.93, east: 18.405, north: -33.898 },
  },
  mountain: {
    /** The lower cable station, the cliffs and the paths at the top. */
    playable: { west: 18.395, south: -33.972, east: 18.432, north: -33.942 },
    /** What can be told apart from up there: from Hout Bay's hills to the harbour, and from Camps Bay to Salt River. */
    backdrop: MOUNTAIN_VIEW,
  },
  coast: {
    /** Chapman's Peak Drive, from the edge of Hout Bay to the edge of Noordhoek. */
    playable: { west: 18.338, south: -34.11, east: 18.386, north: -34.038 },
    /** What can be told apart from the road: Hout Bay and the Sentinel to Long Beach and Kommetjie. */
    backdrop: COAST_VIEW,
  },
}

/** Everything further off than that, out to the far side of Table Bay and False Bay. */
export const HORIZON = MOUNTAIN_HORIZON

export const AREA = {
  overtureRelease: '2026-12-16.0',
  ...BOXES[PLACE],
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
  /** City of Cape Town ground level, a line every two metres, from the 2018 to 2019 laser survey. */
  contours: 'https://citymaps.capetown.gov.za/agsext/rest/services/Theme_Based/ODP_SPLIT_9/MapServer/1/query',
  /** Poly Haven sky (CC0). */
  sky: 'kloofendal_48d_partly_cloudy_puresky',
}

export { toLonLat, toWorld } from '../src/shared/projection'
export type { Pt } from '../src/shared/geometry'
