import 'dotenv/config';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { booleanIntersects, buffer } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import prisma from './config/database';
import { mintUlpinFromCentroid } from './utils/ulpin';
import {
  normalizeBoundaryPoints,
  toClosedGeoJsonPolygon,
} from './utils/spatialOverlap';
import { evaluateBuildingDcrRules } from './services/bandhkamAiService';
import {
  appendLedgerBlock,
  computeSha256Hex,
} from './services/blockchainService';

type SeedAppStatus =
  | 'APPROVED'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ADDITIONAL_INFO_REQUIRED';

interface NashikParcelSpec {
  surveyNumber: string;
  khataNumber: string;
  propertyType: string;
  landUseType: string;
  areaAcres: number;
  locality: string;
  address: string;
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
  ownerEmail: string;
  encumbranceStatus: 'CLEAR' | 'BANK_MORTGAGE';
  encumbranceDetails?: {
    authorityOrBank: string;
    referenceNo: string;
    amountInr: number;
    remarks: string;
  };
  appStatus: SeedAppStatus;
  applicationNumber: string;
  applicantRemarks: string;
  officerRemarks?: string;
  chaturseem: {
    north: string;
    south: string;
    east: string;
    west: string;
  };
  documents: Array<{
    documentType:
      | 'PROPERTY_RECORD'
      | 'OWNERSHIP_DOCUMENT'
      | 'SURVEY_MAP'
      | 'NA_ORDER'
      | 'TAX_RECEIPT'
      | 'BUILDING_PLAN';
    fileName: string;
    customLabel: string;
    note: string;
    reviewStatus: 'ACCEPTED' | 'UNDER_REVIEW' | 'PENDING' | 'REJECTED';
    reviewRemarks?: string;
  }>;
}

const SECTOR_BOUNDS = {
  latMin: 20.0115,
  latMax: 20.0195,
  lngMin: 73.7665,
  lngMax: 73.784,
};

const BUFFER_METERS = 30;

function buildSeedPdfBuffer(
  title: string,
  subtitle: string,
  lines: string[]
): Buffer {
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const contentLines = [title, subtitle, ...lines];
  const streamOps = [
    'BT',
    '/F1 11 Tf',
    '50 740 Td',
    ...contentLines.map((line, idx) =>
      idx === 0 ? `(${esc(line)}) Tj` : `0 -20 Td (${esc(line)}) Tj`
    ),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, 'utf8')} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function makeBoxPolygonPoints(
  latMin: number,
  latMax: number,
  lngMin: number,
  lngMax: number
): [number, number][] {
  const r = (n: number) => Number(n.toFixed(6));
  return [
    [r(latMax), r(lngMin)],
    [r(latMax), r(lngMax)],
    [r(latMin), r(lngMax)],
    [r(latMin), r(lngMin)],
  ];
}

interface ExistingPolyEntry {
  surveyNumber: string;
  poly: Feature<Polygon>;
  buffered: Feature<Polygon | MultiPolygon> | null;
}

function findConflictWithExisting(
  candidatePoly: Feature<Polygon>,
  existingPolys: ExistingPolyEntry[]
): string | null {
  for (const item of existingPolys) {
    try {
      if (booleanIntersects(candidatePoly, item.poly)) {
        return `${item.surveyNumber} (direct intersection)`;
      }
      if (item.buffered && booleanIntersects(candidatePoly, item.buffered)) {
        return `${item.surveyNumber} (within ${BUFFER_METERS}m safety buffer)`;
      }
    } catch {
      // Ignore degenerate geometry edge case
    }
  }
  return null;
}

function resolveNonOverlappingBox(
  spec: NashikParcelSpec,
  existingPolys: ExistingPolyEntry[]
): {
  boundary: [number, number][];
  centerLat: number;
  centerLng: number;
  shifted: boolean;
  conflictDetail: string | null;
} {
  const baseBoundary = makeBoxPolygonPoints(
    spec.latMin,
    spec.latMax,
    spec.lngMin,
    spec.lngMax
  );
  const basePoly = toClosedGeoJsonPolygon(baseBoundary);

  if (basePoly) {
    const conflict = findConflictWithExisting(basePoly, existingPolys);
    if (!conflict) {
      return {
        boundary: baseBoundary,
        centerLat: Number(((spec.latMin + spec.latMax) / 2).toFixed(6)),
        centerLng: Number(((spec.lngMin + spec.lngMax) / 2).toFixed(6)),
        shifted: false,
        conflictDetail: null,
      };
    }

    // Try tiny deterministic offsets inside Nashik sector so manual user plots are untouched
    const latSpan = spec.latMax - spec.latMin;
    const lngSpan = spec.lngMax - spec.lngMin;
    const deltas = [0, 0.00045, -0.00045, 0.0009, -0.0009, 0.00135, -0.00135];

    for (const dLat of deltas) {
      for (const dLng of deltas) {
        if (dLat === 0 && dLng === 0) continue;
        const nLatMin = spec.latMin + dLat;
        const nLatMax = nLatMin + latSpan;
        const nLngMin = spec.lngMin + dLng;
        const nLngMax = nLngMin + lngSpan;

        if (
          nLatMin < SECTOR_BOUNDS.latMin ||
          nLatMax > SECTOR_BOUNDS.latMax ||
          nLngMin < SECTOR_BOUNDS.lngMin ||
          nLngMax > SECTOR_BOUNDS.lngMax
        ) {
          continue;
        }

        const shiftedBoundary = makeBoxPolygonPoints(
          nLatMin,
          nLatMax,
          nLngMin,
          nLngMax
        );
        const shiftedPoly = toClosedGeoJsonPolygon(shiftedBoundary);
        if (!shiftedPoly) continue;

        if (!findConflictWithExisting(shiftedPoly, existingPolys)) {
          return {
            boundary: shiftedBoundary,
            centerLat: Number(((nLatMin + nLatMax) / 2).toFixed(6)),
            centerLng: Number(((nLngMin + nLngMax) / 2).toFixed(6)),
            shifted: true,
            conflictDetail: conflict,
          };
        }
      }
    }

    return {
      boundary: baseBoundary,
      centerLat: Number(((spec.latMin + spec.latMax) / 2).toFixed(6)),
      centerLng: Number(((spec.lngMin + spec.lngMax) / 2).toFixed(6)),
      shifted: false,
      conflictDetail: conflict,
    };
  }

  return {
    boundary: baseBoundary,
    centerLat: Number(((spec.latMin + spec.latMax) / 2).toFixed(6)),
    centerLng: Number(((spec.lngMin + spec.lngMax) / 2).toFixed(6)),
    shifted: false,
    conflictDetail: 'Invalid polygon coordinates',
  };
}

const NASHIK_PARCELS: NashikParcelSpec[] = [
  // ================= 4 APPROVED PARCELS (with ULPINs + Ledger Blocks) =================
  {
    surveyNumber: '31/5/1',
    khataNumber: 'KH-401',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    areaAcres: 0.58,
    locality: 'Kusumagraj Udyan East Fields',
    address: 'Survey 31/5/1, Kusumagraj Udyan East Fields, Gangapur-Makhmalabad Sector, Nashik',
    latMin: 20.0133,
    latMax: 20.0141,
    lngMin: 73.7728,
    lngMax: 73.7743,
    ownerEmail: 'vikram.sonawane@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-NSK-01',
    applicantRemarks:
      'Bagayat irrigated agricultural land near Kusumagraj Udyan East Road with clean 7/12 extract.',
    officerRemarks:
      'Physical boundaries, Kusumagraj Udyan road frontage, and Talathi 7/12 verified cleanly.',
    chaturseem: {
      north: 'Kusumagraj Udyan East Farm Track',
      south: 'Godavari South Irrigation Channel',
      east: 'Open Unmapped Agricultural Strip',
      west: 'Survey 31/5/4 Corridor Reserve',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_7_12_31_5_1_Nashik.pdf',
        customLabel: '7/12 Extract - Nashik Talathi Office',
        note: 'Latest computerized Bagayat 7/12 Utara signed by Talathi Nashik.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Bhogvatadar Vikram Sonawane confirmed.',
      },
      {
        documentType: 'OWNERSHIP_DOCUMENT',
        fileName: 'KharediKhat_31_5_1_Nashik.pdf',
        customLabel: 'Registered Kharedi Khat (Index-II)',
        note: 'Sub-Registrar Nashik-1 registered sale deed Index-II copy.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Deed registration matches 7/12 mutation entry.',
      },
    ],
  },
  {
    surveyNumber: '31/6/5',
    khataNumber: 'KH-402',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    areaAcres: 0.34,
    locality: 'Shreerang Nagar West Bank',
    address: 'Plot 31/6/5, Shreerang Nagar West Bank, Off Gangapur Road, Nashik',
    latMin: 20.013,
    latMax: 20.0138,
    lngMin: 73.7672,
    lngMax: 73.7685,
    ownerEmail: 'priya.kulkarni@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-NSK-02',
    applicantRemarks:
      'NA Residential plot on Shreerang Nagar West Bank with Collector NA Sanad and NMC layout sanction.',
    officerRemarks:
      'NA conversion order and Shreerang Nagar DP Road setbacks verified. Approved for ULPIN mint.',
    chaturseem: {
      north: 'Shreerang Nagar 12m DP Road',
      south: 'Godavari Green Belt Buffer',
      east: 'NMC Garden Reservation Plot',
      west: 'Existing Residential Lane B',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'PropertyCard_31_6_5_Nashik.pdf',
        customLabel: 'Nashik City Survey Property Card',
        note: 'CTSO Nashik Property Card showing NA Residential tenure.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Property card matches CTS boundary.',
      },
      {
        documentType: 'NA_ORDER',
        fileName: 'Collector_NA_Order_31_6_5_Nashik.pdf',
        customLabel: 'Collector NA Order - Nashik',
        note: 'Non-Agricultural residential use permission issued by District Collector Nashik.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Verified with Revenue NA register.',
      },
    ],
  },
  {
    surveyNumber: '32/1/2',
    khataNumber: 'KH-403',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_DRYLAND',
    areaAcres: 0.85,
    locality: 'Central Fields',
    address: 'Gat 32/1/2, Central Fields, Makhmalabad-Gangapur Link, Nashik',
    latMin: 20.0151,
    latMax: 20.0161,
    lngMin: 73.7771,
    lngMax: 73.7787,
    ownerEmail: 'rohan.deshmukh@citizen.in',
    encumbranceStatus: 'BANK_MORTGAGE',
    encumbranceDetails: {
      authorityOrBank: 'Bank of Maharashtra, Nashik Branch',
      referenceNo: 'BOM-NSK-BOJA-2025-419',
      amountInr: 1850000,
      remarks: 'Registered agricultural mortgage Boja charge of Rs. 18,50,000.',
    },
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-NSK-03',
    applicantRemarks:
      'Jirayat parcel with active Bank of Maharashtra Boja noted in 7/12 Other Rights column.',
    officerRemarks:
      'Spatial survey approved with Bank of Maharashtra encumbrance lock (₹18,50,000) recorded.',
    chaturseem: {
      north: 'Makhmalabad Shiv Rasta (Cart Track)',
      south: 'Open Pasture Parcel Reserve',
      east: 'More Wada Eastern Bund',
      west: 'Survey 32/1/1 Open Agricultural Plot',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_7_12_32_1_2_Boja.pdf',
        customLabel: '7/12 Extract with Bank Boja - Nashik Talathi',
        note: '7/12 Other Rights shows Bank of Maharashtra charge ₹18,50,000.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Encumbrance lock synchronized with 7/12 Other Rights.',
      },
      {
        documentType: 'SURVEY_MAP',
        fileName: 'TILR_Mojani_32_1_2_Nashik.pdf',
        customLabel: 'TILR Measurement Sheet (K-Prat)',
        note: 'Deputy Superintendent of Land Records Nashik boundary sketch.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Polygon vertices align with TILR K-Prat.',
      },
    ],
  },
  {
    surveyNumber: '34/1/3',
    khataNumber: 'KH-404',
    propertyType: 'COMMERCIAL',
    landUseType: 'NA_COMMERCIAL',
    areaAcres: 0.46,
    locality: 'More Wada Link Road',
    address: 'Plot 34/1/3, More Wada Link Road, Makhmalabad Naka, Nashik',
    latMin: 20.0178,
    latMax: 20.0187,
    lngMin: 73.7806,
    lngMax: 73.7821,
    ownerEmail: 'amit.patil@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-NSK-04',
    applicantRemarks:
      'NA Commercial corner parcel fronting More Wada Link Road; municipal taxes paid up to date.',
    officerRemarks:
      'Commercial NA order, Link Road abutment, and clear title validated.',
    chaturseem: {
      north: 'More Wada 18m Link Road',
      south: 'NMC Civic Utility Buffer',
      east: 'Makhmalabad Old Naka Road',
      west: 'Unmapped Commercial Corner',
    },
    documents: [
      {
        documentType: 'NA_ORDER',
        fileName: 'Collector_Commercial_NA_34_1_3.pdf',
        customLabel: 'Collector NA Commercial Order - Nashik',
        note: 'Approved NA Commercial conversion order for Survey 34/1/3.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Verified NA commercial clearance.',
      },
      {
        documentType: 'TAX_RECEIPT',
        fileName: 'NMC_PropertyTax_34_1_3_Nashik.pdf',
        customLabel: 'Nashik Municipal Tax Receipt 2025-26',
        note: 'Zero arrears tax payment receipt.',
        reviewStatus: 'ACCEPTED',
      },
    ],
  },

  // ================= 3 SUBMITTED APPLICATIONS (ULPIN pending mint) =================
  {
    surveyNumber: '31/5/7',
    khataNumber: 'KH-405',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_DRYLAND',
    areaAcres: 0.62,
    locality: 'North-West River Bend',
    address: 'Survey 31/5/7, North-West Godavari River Bend, Gangapur-Makhmalabad Sector, Nashik',
    latMin: 20.0182,
    latMax: 20.019,
    lngMin: 73.7716,
    lngMax: 73.7729,
    ownerEmail: 'kavita.baviskar@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-NSK-05',
    applicantRemarks:
      'Freshly digitized boundary along Godavari River Bend; attached 7/12 extract & mutation entry.',
    chaturseem: {
      north: 'Godavari River Floodplain Embankment',
      south: 'Kusumagraj Udyan North Cart Track',
      east: 'Open River-View Scrub Land',
      west: 'Gangapur Pump House Trail',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_7_12_31_5_7_Nashik.pdf',
        customLabel: '7/12 Extract - Nashik Talathi Office',
        note: 'Digital 7/12 Utara downloaded from Bhulekh Mahabhumi portal.',
        reviewStatus: 'PENDING',
      },
      {
        documentType: 'SURVEY_MAP',
        fileName: 'Tippan_Sketch_31_5_7_Nashik.pdf',
        customLabel: 'Village Tippan Sketch Map',
        note: 'Survey boundary sketch showing Godavari River bend frontage.',
        reviewStatus: 'PENDING',
      },
    ],
  },
  {
    surveyNumber: '32/2/4',
    khataNumber: 'KH-406',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    areaAcres: 0.74,
    locality: 'Central-East Fields',
    address: 'Gat 32/2/4, Central-East Fields, Off More Wada Track, Nashik',
    latMin: 20.0149,
    latMax: 20.0159,
    lngMin: 73.7819,
    lngMax: 73.7834,
    ownerEmail: 'vikram.sonawane@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-NSK-06',
    applicantRemarks:
      'Grape vineyard Bagayat plot with drip well registered in 7/12; submitting for Nashik officer check.',
    chaturseem: {
      north: 'More Wada Cart Track',
      south: 'East Irrigation Distributary',
      east: 'Makhmalabad East Farm Road',
      west: 'Open Agricultural Buffer Plot',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_7_12_32_2_4_Nashik.pdf',
        customLabel: '7/12 Bagayat Utara - Nashik Talathi',
        note: 'Includes tube-well and drip irrigation crop entry.',
        reviewStatus: 'PENDING',
      },
    ],
  },
  {
    surveyNumber: '33/1/A',
    khataNumber: 'KH-407',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    areaAcres: 0.29,
    locality: 'Ekta Nagar Colony',
    address: 'Plot 33/1/A, Ekta Nagar Colony, West Gangapur Sector, Nashik',
    latMin: 20.0157,
    latMax: 20.0165,
    lngMin: 73.7669,
    lngMax: 73.7681,
    ownerEmail: 'sneha.joshi@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-NSK-07',
    applicantRemarks:
      'Residential bungalow plot in Ekta Nagar Colony; submitting sale deed and NMC tax receipt.',
    chaturseem: {
      north: 'Ekta Nagar 9m Internal Road',
      south: 'Shreerang Nagar North Link Lane',
      east: 'Colony Open Amenity Plot',
      west: 'West Sector Perimeter Road',
    },
    documents: [
      {
        documentType: 'OWNERSHIP_DOCUMENT',
        fileName: 'Registered_SaleDeed_33_1_A.pdf',
        customLabel: 'Registered Kharedi Khat (Index-II)',
        note: 'Registered Index-II sale deed for Ekta Nagar Plot 33/1/A.',
        reviewStatus: 'PENDING',
      },
      {
        documentType: 'TAX_RECEIPT',
        fileName: 'NMC_Tax_Receipt_33_1_A.pdf',
        customLabel: 'NMC Residential Tax Receipt',
        note: 'Latest annual municipal tax receipt.',
        reviewStatus: 'PENDING',
      },
    ],
  },

  // ================= 2 UNDER_REVIEW APPLICATIONS (Assigned to Nashik Officer) =================
  {
    surveyNumber: '31/6/1',
    khataNumber: 'KH-408',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_DRYLAND',
    areaAcres: 0.68,
    locality: 'North-Central Fields',
    address: 'Survey 31/6/1, North-Central Fields, Kusumagraj-More Wada Belt, Nashik',
    latMin: 20.018,
    latMax: 20.0189,
    lngMin: 73.7756,
    lngMax: 73.7771,
    ownerEmail: 'amit.patil@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'UNDER_REVIEW',
    applicationNumber: 'GT-2026-NSK-08',
    applicantRemarks:
      'Submitting North-Central parcel for verification prior to agricultural boundary fencing.',
    officerRemarks:
      '7/12 Utara accepted in scrutiny; cross-checking TILR K-Prat measurement before final approval.',
    chaturseem: {
      north: 'Godavari River Bank Service Trail',
      south: 'North-Central Village Track',
      east: 'More Wada Link Approach',
      west: 'Open Unsurveyed Meadow',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_7_12_31_6_1_Nashik.pdf',
        customLabel: '7/12 Extract - Nashik Talathi Office',
        note: 'Jirayat dryland 7/12 record for Survey 31/6/1.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Owner name & Gat area verified against Mahabhumi.',
      },
      {
        documentType: 'SURVEY_MAP',
        fileName: 'KPrat_Map_31_6_1_Nashik.pdf',
        customLabel: 'Survey Mojani K-Prat Map',
        note: 'Surveyor corner coordinates pending final site check.',
        reviewStatus: 'UNDER_REVIEW',
      },
    ],
  },
  {
    surveyNumber: '33/2/B',
    khataNumber: 'KH-409',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    areaAcres: 0.52,
    locality: 'South-Central Canal Road',
    address: 'Gat 33/2/B, South-Central Canal Road, Kusumagraj Udyan South, Nashik',
    latMin: 20.0119,
    latMax: 20.0127,
    lngMin: 73.7766,
    lngMax: 73.778,
    ownerEmail: 'kavita.baviskar@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'UNDER_REVIEW',
    applicationNumber: 'GT-2026-NSK-09',
    applicantRemarks:
      'Canal-irrigated Bagayat parcel located south of Kusumagraj Udyan Road.',
    officerRemarks:
      'Sale deed Index-II accepted; canal right-of-way setback verification in progress.',
    chaturseem: {
      north: 'South-Central Canal Service Road',
      south: 'Gangapur Left Bank Canal',
      east: 'Open Canal Easement Plot',
      west: 'Kusumagraj Udyan South Trail',
    },
    documents: [
      {
        documentType: 'OWNERSHIP_DOCUMENT',
        fileName: 'SaleDeed_Index2_33_2_B.pdf',
        customLabel: 'Registered Kharedi Khat (Index-II)',
        note: 'Registered deed executed at Sub-Registrar Nashik.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Chain of title verified.',
      },
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_33_2_B_Nashik.pdf',
        customLabel: '7/12 Extract - Nashik Talathi Office',
        note: 'Includes canal irrigation water rights remark.',
        reviewStatus: 'UNDER_REVIEW',
      },
    ],
  },

  // ================= 1 ADDITIONAL_INFO_REQUIRED APPLICATION (Clarification Requested) =================
  {
    surveyNumber: '34/2/1',
    khataNumber: 'KH-410',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_DRYLAND',
    areaAcres: 0.49,
    locality: 'South-East Fields',
    address: 'Survey 34/2/1, South-East Fields, Off Makhmalabad Naka Road, Nashik',
    latMin: 20.0121,
    latMax: 20.0129,
    lngMin: 73.7811,
    lngMax: 73.7824,
    ownerEmail: 'rohan.deshmukh@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'ADDITIONAL_INFO_REQUIRED',
    applicationNumber: 'GT-2026-NSK-10',
    applicantRemarks:
      'Submitted parcel coordinates and scanned 7/12 copy from home archive.',
    officerRemarks:
      '7/12 Utara crop-column scan blurred; please upload clear latest mutation extract.',
    chaturseem: {
      north: 'South-East Cart Track',
      south: 'Makhmalabad Agricultural Drain',
      east: 'Nashik East Ring Reserve',
      west: 'Open Agricultural Buffer Plot',
    },
    documents: [
      {
        documentType: 'PROPERTY_RECORD',
        fileName: 'Blurred_Satbara_34_2_1_Scan.pdf',
        customLabel: '7/12 Extract - Archive Scan',
        note: 'Uploaded scan of 2023 physical 7/12 printout.',
        reviewStatus: 'REJECTED',
        reviewRemarks:
          '7/12 Utara crop-column scan blurred; please upload clear latest mutation extract.',
      },
      {
        documentType: 'TAX_RECEIPT',
        fileName: 'Gram_Panchayat_Dast_34_2_1.pdf',
        customLabel: 'Land Revenue Receipt (Shet-Sara)',
        note: 'Annual agricultural land revenue receipt.',
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Revenue payment receipt readable.',
      },
    ],
  },
];

async function main() {
  const now = new Date();
  const [adminHash, officerHash, citizenHash] = await Promise.all([
    bcrypt.hash('Admin@1234', 12),
    bcrypt.hash('Officer@1234', 12),
    bcrypt.hash('Citizen@1234', 12),
  ]);

  const makeKycHash = (email: string) =>
    crypto
      .createHash('sha256')
      .update(`geotrust-kyc:${email}:nashik-demo`)
      .digest('hex');

  // Non-destructive upserts: keep all existing accounts intact and ensure Nashik demo users exist
  const admin = await prisma.user.upsert({
    where: { email: 'admin@geotrust.gov.in' },
    update: {},
    create: {
      fullName: 'GeoTrust System Administrator',
      email: 'admin@geotrust.gov.in',
      phone: '+91 9000000001',
      passwordHash: adminHash,
      role: 'ADMIN',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
      kycReferenceHash: makeKycHash('admin@geotrust.gov.in'),
    },
  });

  const officerNashik = await prisma.user.upsert({
    where: { email: 'officer.nashik@geotrust.gov.in' },
    update: {},
    create: {
      fullName: 'Meera Deshpande (Nashik Regional Officer)',
      email: 'officer.nashik@geotrust.gov.in',
      phone: '+91 9000000003',
      passwordHash: officerHash,
      role: 'VERIFICATION_OFFICER',
      assignedRegion: 'Nashik',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
      kycReferenceHash: makeKycHash('officer.nashik@geotrust.gov.in'),
    },
  });

  const citizenSpecs = [
    {
      email: 'rohan.deshmukh@citizen.in',
      fullName: 'Rohan Deshmukh',
      phone: '+91 9822001101',
      verified: true,
    },
    {
      email: 'priya.kulkarni@citizen.in',
      fullName: 'Priya Kulkarni',
      phone: '+91 9822001102',
      verified: true,
    },
    {
      email: 'amit.patil@citizen.in',
      fullName: 'Amit Patil',
      phone: '+91 9822001103',
      verified: true,
    },
    {
      email: 'sneha.joshi@citizen.in',
      fullName: 'Sneha Joshi',
      phone: '+91 9822001104',
      verified: false,
    },
    {
      email: 'vikram.sonawane@citizen.in',
      fullName: 'Vikram Madhav Sonawane',
      phone: '+91 9823405511',
      verified: true,
    },
    {
      email: 'kavita.baviskar@citizen.in',
      fullName: 'Kavita Suresh Baviskar',
      phone: '+91 9823405522',
      verified: true,
    },
  ];

  const userMap = new Map<string, { id: string; fullName: string; email: string }>();
  for (const spec of citizenSpecs) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {},
      create: {
        fullName: spec.fullName,
        email: spec.email,
        phone: spec.phone,
        passwordHash: citizenHash,
        role: 'USER',
        isActive: true,
        isKycVerified: spec.verified,
        ...(spec.verified
          ? {
              kycProvider: 'DIGILOCKER_SANDBOX',
              kycVerifiedAt: now,
              kycReferenceHash: makeKycHash(spec.email),
            }
          : {}),
      },
    });
    userMap.set(spec.email, user);
  }

  // Fetch all existing active Property boundaries before inserting anything
  const existingRows = await prisma.property.findMany({
    where: { deletionStatus: { not: 'APPROVED' } },
    select: { id: true, surveyNumber: true, boundary: true },
  });

  const existingPolys: ExistingPolyEntry[] = [];
  for (const row of existingRows) {
    const pts = normalizeBoundaryPoints(row.boundary);
    const poly = toClosedGeoJsonPolygon(pts);
    if (!poly) continue;
    let buffered: Feature<Polygon | MultiPolygon> | null = null;
    try {
      buffered = buffer(poly, BUFFER_METERS, { units: 'meters' }) || null;
    } catch {
      buffered = null;
    }
    existingPolys.push({
      surveyNumber: row.surveyNumber,
      poly,
      buffered,
    });
  }

  console.log(
    `📍 Loaded ${existingRows.length} existing properties (${existingPolys.length} polygons) for spatial safety check.`
  );

  let insertedCount = 0;
  let skippedExisting = 0;
  let skippedOverlap = 0;

  for (const spec of NASHIK_PARCELS) {
    const existingProp = await prisma.property.findFirst({
      where: { surveyNumber: spec.surveyNumber },
      select: { id: true, ulpin: true },
    });

    if (existingProp) {
      skippedExisting += 1;
      console.log(`⏭️  Skipped ${spec.surveyNumber} (already present in database).`);
      continue;
    }

    const owner = userMap.get(spec.ownerEmail);
    if (!owner) {
      throw new Error(`Missing citizen owner for ${spec.ownerEmail}`);
    }

    const resolved = resolveNonOverlappingBox(spec, existingPolys);
    const candPoly = toClosedGeoJsonPolygon(resolved.boundary);
    if (!candPoly) {
      skippedOverlap += 1;
      console.warn(`⚠️  Skipped ${spec.surveyNumber}: invalid polygon geometry.`);
      continue;
    }

    const remainingConflict = findConflictWithExisting(candPoly, existingPolys);
    if (remainingConflict) {
      skippedOverlap += 1;
      console.warn(
        `⚠️  Skipped ${spec.surveyNumber}: spatial conflict with ${remainingConflict}.`
      );
      continue;
    }

    if (resolved.shifted) {
      console.log(
        `↪️  Shifted ${spec.surveyNumber} cleanly inside sector to clear ${resolved.conflictDetail}.`
      );
    }

    const mintedUlpin =
      spec.appStatus === 'APPROVED'
        ? mintUlpinFromCentroid(
            resolved.centerLat,
            resolved.centerLng,
            'Maharashtra',
            spec.surveyNumber
          )
        : null;

    const property = await prisma.property.create({
      data: {
        ownerId: owner.id,
        createdById: owner.id,
        surveyNumber: spec.surveyNumber,
        propertyType: spec.propertyType,
        area: spec.areaAcres,
        areaUnit: 'ACRES',
        address: spec.address,
        village: 'Nashik (Gangapur-Makhmalabad Sector)',
        taluka: 'Nashik',
        district: 'Nashik',
        state: 'Maharashtra',
        pincode: '422013',
        latitude: resolved.centerLat,
        longitude: resolved.centerLng,
        boundary: resolved.boundary,
        ulpin: mintedUlpin,
        khataNumber: spec.khataNumber,
        occupancyClass: 'CLASS_I',
        landUseType: spec.landUseType,
        encumbranceStatus: spec.encumbranceStatus,
        encumbranceDetails: spec.encumbranceDetails
          ? {
              ...spec.encumbranceDetails,
              updatedAt: now.toISOString(),
            }
          : undefined,
        chaturseem: spec.chaturseem,
      },
    });

    // Track newly inserted polygon immediately so subsequent Nashik parcels also respect 30m separation
    let newBuffered: Feature<Polygon | MultiPolygon> | null = null;
    try {
      newBuffered = buffer(candPoly, BUFFER_METERS, { units: 'meters' }) || null;
    } catch {
      newBuffered = null;
    }
    existingPolys.push({
      surveyNumber: spec.surveyNumber,
      poly: candPoly,
      buffered: newBuffered,
    });

    const createdDocs = [];
    for (const docSpec of spec.documents) {
      const pdfBuffer = buildSeedPdfBuffer(
        `GeoTrust Land Governance - ${docSpec.customLabel}`,
        `District: Nashik | Taluka: Nashik | Village: Gangapur-Makhmalabad Sector`,
        [
          `Survey / Gat No.: ${spec.surveyNumber} | Khata No.: ${spec.khataNumber}`,
          `Registered Occupant: ${owner.fullName}`,
          `Locality: ${spec.locality} | Area: ${spec.areaAcres.toFixed(2)} Acres`,
          `Status: ${docSpec.reviewStatus} | Note: ${docSpec.note}`,
        ]
      );
      const doc = await prisma.document.create({
        data: {
          propertyId: property.id,
          uploadedById: owner.id,
          documentType: docSpec.documentType,
          fileName: docSpec.fileName,
          storagePath: 'postgres',
          mimeType: 'application/pdf',
          fileSize: BigInt(pdfBuffer.length),
          fileData: pdfBuffer,
          fileSha256: computeSha256Hex(pdfBuffer),
          customLabel: docSpec.customLabel,
          note: docSpec.note,
          reviewStatus: docSpec.reviewStatus,
          reviewRemarks: docSpec.reviewRemarks || null,
        },
      });
      createdDocs.push(doc);
    }

    const assignedOfficerId =
      spec.appStatus === 'SUBMITTED' ? null : officerNashik.id;

    const statusHistoryEntries: Array<{
      changedById: string;
      previousStatus?: string;
      newStatus: string;
      remarks: string;
    }> = [
      {
        changedById: owner.id,
        newStatus: 'SUBMITTED',
        remarks: spec.applicantRemarks,
      },
    ];

    if (spec.appStatus === 'UNDER_REVIEW') {
      statusHistoryEntries.push({
        changedById: admin.id,
        previousStatus: 'SUBMITTED',
        newStatus: 'UNDER_REVIEW',
        remarks: `Assigned to ${officerNashik.fullName} for Nashik scrutiny.`,
      });
    } else if (spec.appStatus === 'ADDITIONAL_INFO_REQUIRED') {
      statusHistoryEntries.push(
        {
          changedById: admin.id,
          previousStatus: 'SUBMITTED',
          newStatus: 'UNDER_REVIEW',
          remarks: `Assigned to ${officerNashik.fullName}.`,
        },
        {
          changedById: officerNashik.id,
          previousStatus: 'UNDER_REVIEW',
          newStatus: 'ADDITIONAL_INFO_REQUIRED',
          remarks:
            spec.officerRemarks ||
            'Additional supporting scan requested by verification officer.',
        }
      );
    } else if (spec.appStatus === 'APPROVED') {
      statusHistoryEntries.push(
        {
          changedById: admin.id,
          previousStatus: 'SUBMITTED',
          newStatus: 'UNDER_REVIEW',
          remarks: `Assigned to ${officerNashik.fullName}.`,
        },
        {
          changedById: officerNashik.id,
          previousStatus: 'UNDER_REVIEW',
          newStatus: 'APPROVED',
          remarks:
            spec.officerRemarks || 'Nashik survey and 7/12 extract verified.',
        }
      );
    }

    await prisma.application.create({
      data: {
        applicationNumber: spec.applicationNumber,
        propertyId: property.id,
        applicantId: owner.id,
        assignedOfficerId,
        status: spec.appStatus,
        applicationType: 'PROPERTY_VERIFICATION',
        applicantRemarks: spec.applicantRemarks,
        applicationDocuments: {
          create: createdDocs.map((d) => ({ documentId: d.id })),
        },
        ...(spec.appStatus === 'APPROVED'
          ? {
              verificationRecords: {
                create: {
                  officerId: officerNashik.id,
                  decision: 'APPROVED',
                  remarks:
                    spec.officerRemarks ||
                    'Spatial boundaries and revenue records verified.',
                },
              },
            }
          : spec.appStatus === 'ADDITIONAL_INFO_REQUIRED'
          ? {
              verificationRecords: {
                create: {
                  officerId: officerNashik.id,
                  decision: 'REQUEST_INFORMATION',
                  remarks:
                    spec.officerRemarks ||
                    'Clear 7/12 scan requested from applicant.',
                },
              },
            }
          : {}),
        statusHistory: {
          create: statusHistoryEntries,
        },
      },
    });

    // Anchor LedgerBlocks ONLY for APPROVED parcels and verified (ACCEPTED) documents
    if (spec.appStatus === 'APPROVED' && mintedUlpin) {
      await appendLedgerBlock({
        actorId: owner.id,
        actorRole: 'USER',
        eventType: 'PROPERTY_REGISTERED',
        entityType: 'PROPERTY',
        entityId: property.id,
        ulpin: mintedUlpin,
        payload: {
          surveyNumber: spec.surveyNumber,
          khataNumber: spec.khataNumber,
          district: 'Nashik',
          ulpin: mintedUlpin,
        },
        summary: `Nashik parcel Survey ${spec.surveyNumber} (${spec.locality}) registered • ULPIN ${mintedUlpin}`,
      });

      for (const doc of createdDocs) {
        if (doc.reviewStatus === 'ACCEPTED') {
          await appendLedgerBlock({
            actorId: officerNashik.id,
            actorRole: 'VERIFICATION_OFFICER',
            eventType: 'DOCUMENT_ACCEPTED',
            entityType: 'DOCUMENT',
            entityId: doc.id,
            ulpin: mintedUlpin,
            payload: {
              fileName: doc.fileName,
              fileSha256: doc.fileSha256,
              customLabel: doc.customLabel,
            },
            summary: `${doc.customLabel || doc.fileName} SHA-256 verified on Survey ${spec.surveyNumber}`,
          });
        }
      }

      await appendLedgerBlock({
        actorId: officerNashik.id,
        actorRole: 'VERIFICATION_OFFICER',
        eventType: 'PROPERTY_VERIFICATION_APPROVED',
        entityType: 'APPLICATION',
        entityId: property.id,
        ulpin: mintedUlpin,
        payload: {
          applicationNumber: spec.applicationNumber,
          surveyNumber: spec.surveyNumber,
          encumbranceStatus: spec.encumbranceStatus,
          ulpin: mintedUlpin,
        },
        summary: `Nashik verification ${spec.applicationNumber} APPROVED & ULPIN ${mintedUlpin} minted`,
      });
    }

    insertedCount += 1;
    console.log(
      `✅ Added Survey ${spec.surveyNumber} [${spec.appStatus}] -> Owner: ${owner.fullName}`
    );
  }

  // Attach 1 SUBMITTED Bandhkam Parwanagi application on Survey 31/6/5 (Shreerang Nagar West Bank)
  const shreerangParcel = await prisma.property.findFirst({
    where: { surveyNumber: '31/6/5' },
  });
  const priyaUser = userMap.get('priya.kulkarni@citizen.in');

  if (shreerangParcel && priyaUser) {
    const existingPermit = await prisma.buildingPermission.findUnique({
      where: { permitNumber: 'BP-2026-NSK-3165' },
    });

    if (!existingPermit) {
      const plotAreaSqm = Number((0.34 * 4046.8564224).toFixed(2)); // ~1375.93 sq.m
      const planPdf = buildSeedPdfBuffer(
        'NMC Bandhkam Parwanagi - Architectural Floor Plan',
        'COA Reg Architect: Ar. Saurabh Deshmukh (CA/2020/114208)',
        [
          'Project: Godavari Terrace Residences (G+2) | Survey 31/6/5, Shreerang Nagar, Nashik',
          `Plot Area: ${plotAreaSqm} Sq.m | Proposed Built-Up: 1180 Sq.m`,
          'Ground Coverage: 410 Sq.m | Floors: 3 (G+2, Height: 10.2m)',
          'Abutting Road Width: 12.0m | Setbacks: F 4.5m / R 3.0m / L 2.0m / R 2.0m',
        ]
      );

      const planDoc = await prisma.document.create({
        data: {
          propertyId: shreerangParcel.id,
          uploadedById: priyaUser.id,
          documentType: 'BUILDING_PLAN',
          fileName: 'Shreerang_Nagar_Plan_31_6_5_Nashik.pdf',
          storagePath: 'postgres',
          mimeType: 'application/pdf',
          fileSize: BigInt(planPdf.length),
          fileData: planPdf,
          fileSha256: computeSha256Hex(planPdf),
          customLabel: 'NMC Architectural Sanction Plan (COA Signed)',
          note: 'G+2 residential building plan for Shreerang Nagar Plot 31/6/5.',
          reviewStatus: 'PENDING',
        },
      });

      const setbacks = {
        frontMeters: 4.5,
        rearMeters: 3.0,
        leftMeters: 2.0,
        rightMeters: 2.0,
      };
      const greenCompliance = {
        rainwaterHarvesting: true,
        solarRooftop: true,
        sewageTreatment: false,
      };
      const dcrReport = evaluateBuildingDcrRules({
        plotAreaSqm,
        proposedBuiltUpAreaSqm: 1180,
        groundCoverageSqm: 410,
        numberOfFloors: 3,
        buildingHeightMeters: 10.2,
        abuttingRoadWidthMeters: 12,
        setbacks,
        greenCompliance,
        constructionType: 'NEW_RESIDENTIAL',
        landUseType: shreerangParcel.landUseType || 'NA_RESIDENTIAL',
        occupancyClass: shreerangParcel.occupancyClass || 'CLASS_I',
        encumbranceStatus: shreerangParcel.encumbranceStatus || 'CLEAR',
      });

      await prisma.buildingPermission.create({
        data: {
          permitNumber: 'BP-2026-NSK-3165',
          propertyId: shreerangParcel.id,
          applicantId: priyaUser.id,
          projectTitle: 'Godavari Terrace Residences (G+2) — Shreerang Nagar',
          constructionType: 'NEW_RESIDENTIAL',
          plotAreaSqm,
          proposedBuiltUpAreaSqm: 1180,
          groundCoverageSqm: 410,
          proposedFsi: dcrReport.proposedFsi,
          permissibleFsi: dcrReport.permissibleFsi,
          numberOfFloors: 3,
          buildingHeightMeters: 10.2,
          abuttingRoadWidthMeters: 12,
          setbacks,
          architectName: 'Ar. Saurabh Deshmukh',
          architectLicenseNo: 'CA/2020/114208',
          greenCompliance,
          developmentFeeInr: dcrReport.developmentFeeInr,
          dcrComplianceReport: dcrReport as unknown as object,
          aiScrutinyReport: {
            engine: 'DETERMINISTIC_FALLBACK',
            trustScore: 93,
            riskLevel: 'LOW',
            extractedMetadata: {
              surveyNumberFound: '31/6/5',
              areaMentioned: `${plotAreaSqm} sq.m`,
              architectVerified: true,
              documentCountAnalyzed: 1,
            },
            discrepancies: [],
            recommendations: [
              'Verify COA architect license CA/2020/114208 & Shreerang Nagar 12m road frontage before recommending Commencement Certificate (CC).',
            ],
            executiveBrief:
              `Proposed G+2 residential structure on Survey 31/6/5 (Shreerang Nagar, Nashik) uses FSI ${dcrReport.proposedFsi} <= permissible ${dcrReport.permissibleFsi}. Parcel has CLEAR title and ULPIN ${shreerangParcel.ulpin || 'minted'}.`,
            analyzedAt: now.toISOString(),
          },
          supportingDocIds: [planDoc.id],
          status: 'SUBMITTED',
        },
      });
      console.log('✅ Added SUBMITTED Bandhkam Parwanagi permit BP-2026-NSK-3165 on Survey 31/6/5.');
    } else {
      console.log('⏭️  Skipped BP-2026-NSK-3165 (already present).');
    }
  }

  console.log('\n📊 Nashik Additive Demo Seed Summary:');
  console.log(`   Parcels inserted : ${insertedCount}`);
  console.log(`   Already existed  : ${skippedExisting}`);
  console.log(`   Overlap skipped  : ${skippedOverlap}`);
  console.log('   Added Citizens   : vikram.sonawane@citizen.in, kavita.baviskar@citizen.in (Citizen@1234)');
}

main()
  .catch((err) => {
    console.error('❌ Nashik additive seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
