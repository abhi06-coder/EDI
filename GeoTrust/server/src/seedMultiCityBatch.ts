import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { area, booleanIntersects, buffer, centroid } from '@turf/turf';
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

type BatchAppStatus =
  | 'APPROVED'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ADDITIONAL_INFO_REQUIRED';

interface MultiCityParcelSpec {
  surveyNumber: string;
  khataNumber: string;
  propertyType: 'RESIDENTIAL' | 'COMMERCIAL' | 'AGRICULTURAL' | 'INDUSTRIAL';
  landUseType: string;
  village: string;
  taluka: string;
  district: 'Pune' | 'Nashik';
  pincode: string;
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
  appStatus: BatchAppStatus;
  applicationNumber: string;
  applicantRemarks: string;
  officerRemarks?: string;
  chaturseem: {
    north: string;
    south: string;
    east: string;
    west: string;
  };
  sanctionedBandhkam?: {
    permitNumber: string;
    projectTitle: string;
    architectName: string;
    architectLicenseNo: string;
  };
}

const BUFFER_METERS = 25;

function makeBoxPolygon(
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

function buildSeedPdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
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

const MULTI_CITY_PARCELS: MultiCityParcelSpec[] = [
  // ================= PUNE — KONDHWA BUDRUK & UNDRI (8 PLOTS) =================
  {
    surveyNumber: '41/2/A',
    khataNumber: 'KH-501',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Kondhwa Budruk',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411048',
    latMin: 18.4581,
    latMax: 18.459,
    lngMin: 73.8891,
    lngMax: 73.8903,
    ownerEmail: 'priya.kulkarni@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-KND-01',
    applicantRemarks: 'Kondhwa Budruk NA residential layout plot with PMC tax clearance.',
    officerRemarks: 'NA Sanad & Kondhwa DP Road frontage verified.',
    chaturseem: {
      north: 'Kondhwa-Saswad 18m DP Road',
      south: 'Plot 41/2/B Residential Layout',
      east: 'PMC Open Amenity Space',
      west: 'NIBM Link Service Lane',
    },
  },
  {
    surveyNumber: '41/2/B',
    khataNumber: 'KH-502',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Kondhwa Budruk',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411048',
    latMin: 18.4562,
    latMax: 18.4572,
    lngMin: 73.8891,
    lngMax: 73.8904,
    ownerEmail: 'rohan.deshmukh@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-KND-02',
    applicantRemarks: 'Sanctioned NA residential housing plot at Kondhwa Budruk.',
    officerRemarks: 'Boundary alignment and occupancy clearance completed.',
    chaturseem: {
      north: 'Survey 41/2/A Open Buffer',
      south: 'Kondhwa 12m Colony Road',
      east: 'Green Park Society',
      west: 'Hilltop Approach Road',
    },
    sanctionedBandhkam: {
      permitNumber: 'BP-2026-KND-412B',
      projectTitle: 'Emerald Crest Enclave (G+3)',
      architectName: 'Ar. Prachi Kulkarni',
      architectLicenseNo: 'CA/2017/88410',
    },
  },
  {
    surveyNumber: '42/1/C',
    khataNumber: 'KH-503',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    village: 'Kondhwa Budruk',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411048',
    latMin: 18.4581,
    latMax: 18.4592,
    lngMin: 73.8924,
    lngMax: 73.8941,
    ownerEmail: 'amit.patil@citizen.in',
    encumbranceStatus: 'BANK_MORTGAGE',
    encumbranceDetails: {
      authorityOrBank: 'State Bank of India, Kondhwa Branch',
      referenceNo: 'SBI-KND-MTG-2025-331',
      amountInr: 2400000,
      remarks: 'Registered agricultural & cold-storage mortgage charge ₹24,00,000.',
    },
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-KND-03',
    applicantRemarks: 'Bagayat plot with registered SBI mortgage Boja in 7/12 Other Rights.',
    officerRemarks: 'Verified spatial title along with active Bank Mortgage lock.',
    chaturseem: {
      north: 'Kondhwa Foothills Track',
      south: 'Irrigation Nala Buffer',
      east: 'Undri West Boundary',
      west: 'Survey 41/2 Amenity Strip',
    },
  },
  {
    surveyNumber: '43/4/1',
    khataNumber: 'KH-504',
    propertyType: 'COMMERCIAL',
    landUseType: 'NA_COMMERCIAL',
    village: 'Undri',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411060',
    latMin: 18.454,
    latMax: 18.4551,
    lngMin: 73.9021,
    lngMax: 73.9036,
    ownerEmail: 'vikram.sonawane@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-UND-04',
    applicantRemarks: 'Commercial retail frontage plot near Undri NIBM Junction.',
    officerRemarks: 'NA commercial Sanad and 24m Undri Main Road frontage confirmed.',
    chaturseem: {
      north: 'Undri-Corinthians 24m Road',
      south: 'Open Commercial Parking Lot',
      east: 'NIBM-Undri Chowk Approach',
      west: 'Residential Sector 43/3',
    },
  },
  {
    surveyNumber: '44/1/A',
    khataNumber: 'KH-505',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Undri',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411060',
    latMin: 18.4565,
    latMax: 18.4574,
    lngMin: 73.9062,
    lngMax: 73.9074,
    ownerEmail: 'sneha.joshi@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-UND-05',
    applicantRemarks: 'NA residential plot in Undri East; freshly uploaded Index-II deed.',
    chaturseem: {
      north: 'Undri 12m Internal Road',
      south: 'Municipal Park Strip',
      east: 'Handewadi Approach Trail',
      west: 'Open Residential Plot',
    },
  },
  {
    surveyNumber: '44/3/2',
    khataNumber: 'KH-506',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_DRYLAND',
    village: 'Undri',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411060',
    latMin: 18.4521,
    latMax: 18.4533,
    lngMin: 73.9088,
    lngMax: 73.9104,
    ownerEmail: 'kavita.baviskar@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-UND-06',
    applicantRemarks: 'Undri hillside Jirayat dryland parcel mapped with satellite corners.',
    chaturseem: {
      north: 'Undri Hills Cart Track',
      south: 'Foothill Green Belt',
      east: 'Wadachi Wadi Link Road',
      west: 'Survey 44/2 Pasture',
    },
  },
  {
    surveyNumber: '45/2/1',
    khataNumber: 'KH-507',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Kondhwa Budruk',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411048',
    latMin: 18.4608,
    latMax: 18.4617,
    lngMin: 73.8965,
    lngMax: 73.8977,
    ownerEmail: 'priya.kulkarni@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'UNDER_REVIEW',
    applicationNumber: 'GT-2026-KND-07',
    applicantRemarks: 'Villa plot along Kondhwa-Undri connector; submitted for PMC NA check.',
    officerRemarks: 'Assigned to Pune Officer; verifying Index-II stamp duty receipt.',
    chaturseem: {
      north: 'Kondhwa-Undri 15m Connector',
      south: 'Hillview Terrace Lane',
      east: 'Undri Border Stone',
      west: 'Survey 45/1 Open Plot',
    },
  },
  {
    surveyNumber: '46/1/D',
    khataNumber: 'KH-508',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    village: 'Undri',
    taluka: 'Haveli',
    district: 'Pune',
    pincode: '411060',
    latMin: 18.4606,
    latMax: 18.4617,
    lngMin: 73.9012,
    lngMax: 73.9027,
    ownerEmail: 'amit.patil@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'ADDITIONAL_INFO_REQUIRED',
    applicationNumber: 'GT-2026-UND-08',
    applicantRemarks: 'Submitting farm orchard boundary and older TILR measurement.',
    officerRemarks: 'Please attach updated 2026 Bhulekh 7/12 extract with mutation number.',
    chaturseem: {
      north: 'Undri North Irrigation Channel',
      south: 'Farm Link Track',
      east: 'Hadapsar Bypass Trail',
      west: 'Open Agricultural Reserve',
    },
  },

  // ================= PUNE — HINJEWADI PHASE 2 (6 PLOTS) =================
  {
    surveyNumber: '78/1/1',
    khataNumber: 'KH-601',
    propertyType: 'COMMERCIAL',
    landUseType: 'NA_COMMERCIAL',
    village: 'Hinjewadi Phase 2',
    taluka: 'Mulshi',
    district: 'Pune',
    pincode: '411057',
    latMin: 18.5912,
    latMax: 18.5925,
    lngMin: 73.7141,
    lngMax: 73.7159,
    ownerEmail: 'amit.patil@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-HJD-01',
    applicantRemarks: 'IT/ITES commercial annex plot in MIDC Hinjewadi Phase 2 corridor.',
    officerRemarks: 'MIDC lease clearance and 24m IT corridor frontage verified.',
    chaturseem: {
      north: 'Hinjewadi Phase 2 24m Spine Road',
      south: 'MIDC Utility Substation Buffer',
      east: 'Phase 2 Metro Feeder Lane',
      west: 'Survey 77 IT Campus',
    },
  },
  {
    surveyNumber: '78/3/A',
    khataNumber: 'KH-602',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Hinjewadi Phase 2',
    taluka: 'Mulshi',
    district: 'Pune',
    pincode: '411057',
    latMin: 18.5945,
    latMax: 18.5956,
    lngMin: 73.7182,
    lngMax: 73.7196,
    ownerEmail: 'priya.kulkarni@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-HJD-02',
    applicantRemarks: 'PMRDA residential high-rise zone plot near Wipro Circle West.',
    officerRemarks: 'PMRDA zone certificate and clean 7/12 confirmed.',
    chaturseem: {
      north: 'Maan-Hinjewadi 18m DP Road',
      south: 'Residential Co-op Housing Society',
      east: 'Public Amenity Green Zone',
      west: 'Phase 2 Internal Road',
    },
  },
  {
    surveyNumber: '79/2/B',
    khataNumber: 'KH-603',
    propertyType: 'COMMERCIAL',
    landUseType: 'NA_COMMERCIAL',
    village: 'Hinjewadi Phase 2',
    taluka: 'Mulshi',
    district: 'Pune',
    pincode: '411057',
    latMin: 18.591,
    latMax: 18.5921,
    lngMin: 73.7224,
    lngMax: 73.7239,
    ownerEmail: 'rohan.deshmukh@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-HJD-03',
    applicantRemarks: 'Commercial retail & co-working plaza in Infotech Park Phase 2.',
    officerRemarks: 'Commercial NA conversion and setback clearances verified.',
    chaturseem: {
      north: 'Phase 2 Main Boulevard',
      south: 'Open Commercial Reserve',
      east: 'Metro Station Link Plaza',
      west: 'Survey 79/1 Office Block',
    },
  },
  {
    surveyNumber: '80/1/4',
    khataNumber: 'KH-604',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Hinjewadi Phase 2',
    taluka: 'Mulshi',
    district: 'Pune',
    pincode: '411057',
    latMin: 18.5974,
    latMax: 18.5984,
    lngMin: 73.7145,
    lngMax: 73.7158,
    ownerEmail: 'vikram.sonawane@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-HJD-04',
    applicantRemarks: 'Township residential plot submitted for PMRDA & ULPIN clearance.',
    chaturseem: {
      north: 'Maan Village Link Road',
      south: 'Township Open Space',
      east: 'Phase 2 North Corridor',
      west: 'Hinjewadi West Green Belt',
    },
  },
  {
    surveyNumber: '81/2/1',
    khataNumber: 'KH-605',
    propertyType: 'INDUSTRIAL',
    landUseType: 'NA_INDUSTRIAL',
    village: 'Hinjewadi Phase 2',
    taluka: 'Mulshi',
    district: 'Pune',
    pincode: '411057',
    latMin: 18.5972,
    latMax: 18.5984,
    lngMin: 73.7248,
    lngMax: 73.7265,
    ownerEmail: 'kavita.baviskar@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'UNDER_REVIEW',
    applicationNumber: 'GT-2026-HJD-05',
    applicantRemarks: 'Data-center & clean industrial logistics parcel in Hinjewadi Phase 2.',
    officerRemarks: 'PMRDA industrial zoning NOC under technical verification.',
    chaturseem: {
      north: 'Maan Industrial Service Road',
      south: 'IT Logistics Staging Yard',
      east: 'Wakad-Maan Feeder Road',
      west: 'Survey 81/1 Plot',
    },
  },
  {
    surveyNumber: '82/4/C',
    khataNumber: 'KH-606',
    propertyType: 'COMMERCIAL',
    landUseType: 'NA_COMMERCIAL',
    village: 'Hinjewadi Phase 2',
    taluka: 'Mulshi',
    district: 'Pune',
    pincode: '411057',
    latMin: 18.5942,
    latMax: 18.5953,
    lngMin: 73.7275,
    lngMax: 73.7289,
    ownerEmail: 'sneha.joshi@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'UNDER_REVIEW',
    applicationNumber: 'GT-2026-HJD-06',
    applicantRemarks: 'Mixed-use commercial parcel near Phase 2 eastern interchange.',
    officerRemarks: 'Cross-checking registered Index-II and Collector NA Sanad.',
    chaturseem: {
      north: 'Phase 2 East Interchange Road',
      south: 'Parking & Amenity Belt',
      east: 'Wakad Service Link',
      west: 'Open Commercial Buffer',
    },
  },

  // ================= NASHIK — GANGAPUR ROAD & PANCHAVATI (6 PLOTS) =================
  {
    surveyNumber: '112/1/A',
    khataNumber: 'KH-701',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    village: 'Gangapur Road West',
    taluka: 'Nashik',
    district: 'Nashik',
    pincode: '422013',
    latMin: 20.0248,
    latMax: 20.0259,
    lngMin: 73.7435,
    lngMax: 73.7451,
    ownerEmail: 'vikram.sonawane@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-GNG-01',
    applicantRemarks: 'Export-grade table grape vineyard on Gangapur Road West.',
    officerRemarks: 'Vineyard Bagayat 7/12 and Someshwar canal water pass verified.',
    chaturseem: {
      north: 'Gangapur Dam Approach Road',
      south: 'Godavari Left Irrigated Strip',
      east: 'Vineyard Estate Bund',
      west: 'Someshwar Farm Track',
    },
  },
  {
    surveyNumber: '112/4/B',
    khataNumber: 'KH-702',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    village: 'Gangapur Road West',
    taluka: 'Nashik',
    district: 'Nashik',
    pincode: '422013',
    latMin: 20.0274,
    latMax: 20.0285,
    lngMin: 73.7485,
    lngMax: 73.75,
    ownerEmail: 'kavita.baviskar@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-GNG-02',
    applicantRemarks: 'Irrigated Nashik vineyard estate parcel off Gangapur Road.',
    officerRemarks: 'Verified TILR boundary & mutation extract.',
    chaturseem: {
      north: 'Nashik Vineyard Belt Trail',
      south: 'Gangapur 15m Service Road',
      east: 'Sawarkar Nagar Extension',
      west: 'Survey 112/1/A Corridor',
    },
  },
  {
    surveyNumber: '113/2/1',
    khataNumber: 'KH-703',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Gangapur Road West',
    taluka: 'Nashik',
    district: 'Nashik',
    pincode: '422013',
    latMin: 20.0245,
    latMax: 20.0254,
    lngMin: 73.7512,
    lngMax: 73.7525,
    ownerEmail: 'rohan.deshmukh@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-GNG-03',
    applicantRemarks: 'NA residential plot along Gangapur Road West; awaiting Nashik check.',
    chaturseem: {
      north: 'Gangapur Colony 12m Road',
      south: 'Municipal Garden Plot',
      east: 'Anandwalli Service Lane',
      west: 'Open NA Layout Reserve',
    },
  },
  {
    surveyNumber: '204/1/A',
    khataNumber: 'KH-704',
    propertyType: 'RESIDENTIAL',
    landUseType: 'NA_RESIDENTIAL',
    village: 'Panchavati',
    taluka: 'Nashik',
    district: 'Nashik',
    pincode: '422003',
    latMin: 20.0151,
    latMax: 20.016,
    lngMin: 73.8025,
    lngMax: 73.8038,
    ownerEmail: 'priya.kulkarni@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'APPROVED',
    applicationNumber: 'GT-2026-PNC-04',
    applicantRemarks: 'Panchavati NMC residential plot with CTS property card & NA approval.',
    officerRemarks: 'CTS Property Card & NMC DP alignment verified.',
    chaturseem: {
      north: 'Panchavati 12m Internal Road',
      south: 'Ramkund Approach Buffer',
      east: 'Nimani Depot Lane',
      west: 'Adgaobagh Colony Track',
    },
  },
  {
    surveyNumber: '205/3/2',
    khataNumber: 'KH-705',
    propertyType: 'COMMERCIAL',
    landUseType: 'NA_COMMERCIAL',
    village: 'Panchavati',
    taluka: 'Nashik',
    district: 'Nashik',
    pincode: '422003',
    latMin: 20.0188,
    latMax: 20.0197,
    lngMin: 73.8068,
    lngMax: 73.808,
    ownerEmail: 'amit.patil@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'UNDER_REVIEW',
    applicationNumber: 'GT-2026-PNC-05',
    applicantRemarks: 'Panchavati market commercial plot under Nashik officer inspection.',
    officerRemarks: 'Verifying NMC commercial setback & tax receipt.',
    chaturseem: {
      north: 'Panchavati Karanja Link Road',
      south: 'NMC Civic Amenity Plot',
      east: 'Dindori Road Approach',
      west: 'Survey 205/2 Shop Line',
    },
  },
  {
    surveyNumber: '206/1/B',
    khataNumber: 'KH-706',
    propertyType: 'AGRICULTURAL',
    landUseType: 'AGRICULTURAL_BAGAYAT',
    village: 'Panchavati',
    taluka: 'Nashik',
    district: 'Nashik',
    pincode: '422003',
    latMin: 20.0155,
    latMax: 20.0166,
    lngMin: 73.8105,
    lngMax: 73.812,
    ownerEmail: 'sneha.joshi@citizen.in',
    encumbranceStatus: 'CLEAR',
    appStatus: 'SUBMITTED',
    applicationNumber: 'GT-2026-PNC-06',
    applicantRemarks: 'Guava & pomegranate orchard in Panchavati East agricultural belt.',
    chaturseem: {
      north: 'Mhasrul-Panchavati Farm Track',
      south: 'Nasardi East Stream Buffer',
      east: 'Aurangabad Road Service Belt',
      west: 'Open Agricultural Field',
    },
  },
];

async function main() {
  const now = new Date();
  const [adminHash, officerHash, citizenHash] = await Promise.all([
    bcrypt.hash('Admin@1234', 12),
    bcrypt.hash('Officer@1234', 12),
    bcrypt.hash('Citizen@1234', 12),
  ]);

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
    },
  });

  const officerPune = await prisma.user.upsert({
    where: { email: 'officer@geotrust.gov.in' },
    update: {},
    create: {
      fullName: 'Rajeshwar Kulkarni (Verification Officer)',
      email: 'officer@geotrust.gov.in',
      phone: '+91 9000000002',
      passwordHash: officerHash,
      role: 'VERIFICATION_OFFICER',
      assignedRegion: 'Pune',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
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
    },
  });

  const citizenEmails = [
    { email: 'rohan.deshmukh@citizen.in', name: 'Rohan Deshmukh', verified: true },
    { email: 'priya.kulkarni@citizen.in', name: 'Priya Kulkarni', verified: true },
    { email: 'amit.patil@citizen.in', name: 'Amit Patil', verified: true },
    { email: 'sneha.joshi@citizen.in', name: 'Sneha Joshi', verified: false },
    { email: 'vikram.sonawane@citizen.in', name: 'Vikram Madhav Sonawane', verified: true },
    { email: 'kavita.baviskar@citizen.in', name: 'Kavita Suresh Baviskar', verified: true },
  ];

  const userMap = new Map<string, { id: string; fullName: string; email: string }>();
  for (const c of citizenEmails) {
    const u = await prisma.user.upsert({
      where: { email: c.email },
      update: {},
      create: {
        fullName: c.name,
        email: c.email,
        passwordHash: citizenHash,
        role: 'USER',
        isActive: true,
        isKycVerified: c.verified,
        ...(c.verified
          ? { kycProvider: 'DIGILOCKER_SANDBOX', kycVerifiedAt: now }
          : {}),
      },
    });
    userMap.set(c.email, u);
  }

  const existingProps = await prisma.property.findMany({
    where: { deletionStatus: { not: 'APPROVED' } },
    select: { surveyNumber: true, boundary: true },
  });

  const existingPolys: Array<{
    surveyNumber: string;
    poly: Feature<Polygon>;
    buffered: Feature<Polygon | MultiPolygon> | null;
  }> = [];

  for (const p of existingProps) {
    const poly = toClosedGeoJsonPolygon(normalizeBoundaryPoints(p.boundary));
    if (!poly) continue;
    let buffered: Feature<Polygon | MultiPolygon> | null = null;
    try {
      buffered = buffer(poly, BUFFER_METERS, { units: 'meters' }) || null;
    } catch {
      buffered = null;
    }
    existingPolys.push({ surveyNumber: p.surveyNumber, poly, buffered });
  }

  console.log(
    `📍 Loaded ${existingProps.length} existing parcels for Turf.js spatial checks.`
  );

  let createdCount = 0;
  let skippedCount = 0;

  for (const spec of MULTI_CITY_PARCELS) {
    const duplicate = await prisma.property.findFirst({
      where: { surveyNumber: spec.surveyNumber },
      select: { id: true },
    });
    if (duplicate) {
      skippedCount += 1;
      console.log(`⏭️  Skipped Survey ${spec.surveyNumber} (already exists).`);
      continue;
    }

    const owner = userMap.get(spec.ownerEmail);
    if (!owner) {
      throw new Error(`Owner ${spec.ownerEmail} not found.`);
    }

    const boundary = makeBoxPolygon(
      spec.latMin,
      spec.latMax,
      spec.lngMin,
      spec.lngMax
    );
    const poly = toClosedGeoJsonPolygon(boundary);
    if (!poly) {
      skippedCount += 1;
      continue;
    }

    let conflictSurvey: string | null = null;
    for (const ex of existingPolys) {
      try {
        if (
          booleanIntersects(poly, ex.poly) ||
          (ex.buffered && booleanIntersects(poly, ex.buffered))
        ) {
          conflictSurvey = ex.surveyNumber;
          break;
        }
      } catch {
        // Ignore degenerate comparison
      }
    }

    if (conflictSurvey) {
      skippedCount += 1;
      console.warn(
        `⚠️  Skipped Survey ${spec.surveyNumber}: overlaps/too close to ${conflictSurvey}.`
      );
      continue;
    }

    const areaSqm = area(poly);
    const areaAcres = Number((areaSqm / 4046.8564224).toFixed(4));
    const cent = centroid(poly);
    const [centLng, centLat] = cent.geometry.coordinates;
    const ulpin =
      spec.appStatus === 'APPROVED'
        ? mintUlpinFromCentroid(centLat, centLng, 'Maharashtra', spec.surveyNumber)
        : null;

    const regionalOfficer =
      spec.district === 'Nashik' ? officerNashik : officerPune;

    const property = await prisma.property.create({
      data: {
        ownerId: owner.id,
        createdById: owner.id,
        surveyNumber: spec.surveyNumber,
        propertyType: spec.propertyType,
        area: areaAcres,
        areaUnit: 'ACRES',
        address: `Survey ${spec.surveyNumber}, ${spec.village}, Tal. ${spec.taluka}, Dist. ${spec.district}`,
        village: spec.village,
        taluka: spec.taluka,
        district: spec.district,
        state: 'Maharashtra',
        pincode: spec.pincode,
        latitude: Number(centLat.toFixed(6)),
        longitude: Number(centLng.toFixed(6)),
        boundary,
        ulpin,
        khataNumber: spec.khataNumber,
        occupancyClass: 'CLASS_I',
        landUseType: spec.landUseType,
        encumbranceStatus: spec.encumbranceStatus,
        encumbranceDetails: spec.encumbranceDetails
          ? { ...spec.encumbranceDetails, updatedAt: now.toISOString() }
          : undefined,
        chaturseem: spec.chaturseem,
      },
    });

    const pdfBuf = buildSeedPdfBuffer(
      `GeoTrust Land Governance - Digital 7/12 Extract (${spec.village})`,
      `Taluka: ${spec.taluka} | District: ${spec.district}`,
      [
        `Survey / Gat No.: ${spec.surveyNumber} | Khata No.: ${spec.khataNumber}`,
        `Occupant: ${owner.fullName} | Area: ${areaAcres.toFixed(3)} Acres`,
        `Land Use: ${spec.landUseType} | Encumbrance: ${spec.encumbranceStatus}`,
      ]
    );

    const doc = await prisma.document.create({
      data: {
        propertyId: property.id,
        uploadedById: owner.id,
        documentType: 'PROPERTY_RECORD',
        fileName: `Satbara_${spec.surveyNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
        storagePath: 'postgres',
        mimeType: 'application/pdf',
        fileSize: BigInt(pdfBuf.length),
        fileData: pdfBuf,
        fileSha256: computeSha256Hex(pdfBuf),
        customLabel: `7/12 Extract - ${spec.village} (${spec.district})`,
        note: `Certified revenue extract for Survey ${spec.surveyNumber}.`,
        reviewStatus:
          spec.appStatus === 'APPROVED'
            ? 'ACCEPTED'
            : spec.appStatus === 'ADDITIONAL_INFO_REQUIRED'
            ? 'REJECTED'
            : spec.appStatus === 'UNDER_REVIEW'
            ? 'UNDER_REVIEW'
            : 'PENDING',
        reviewRemarks: spec.officerRemarks || null,
      },
    });

    const statusHistory: Array<{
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

    if (spec.appStatus !== 'SUBMITTED') {
      statusHistory.push({
        changedById: admin.id,
        previousStatus: 'SUBMITTED',
        newStatus: 'UNDER_REVIEW',
        remarks: `Assigned to ${regionalOfficer.fullName}.`,
      });
    }
    if (spec.appStatus === 'APPROVED' || spec.appStatus === 'ADDITIONAL_INFO_REQUIRED') {
      statusHistory.push({
        changedById: regionalOfficer.id,
        previousStatus: 'UNDER_REVIEW',
        newStatus: spec.appStatus,
        remarks: spec.officerRemarks || `Updated to ${spec.appStatus}.`,
      });
    }

    await prisma.application.create({
      data: {
        applicationNumber: spec.applicationNumber,
        propertyId: property.id,
        applicantId: owner.id,
        assignedOfficerId:
          spec.appStatus === 'SUBMITTED' ? null : regionalOfficer.id,
        status: spec.appStatus,
        applicationType: 'PROPERTY_VERIFICATION',
        applicantRemarks: spec.applicantRemarks,
        applicationDocuments: { create: [{ documentId: doc.id }] },
        ...(spec.appStatus === 'APPROVED'
          ? {
              verificationRecords: {
                create: {
                  officerId: regionalOfficer.id,
                  decision: 'APPROVED',
                  remarks: spec.officerRemarks || 'Verified and approved.',
                },
              },
            }
          : spec.appStatus === 'ADDITIONAL_INFO_REQUIRED'
          ? {
              verificationRecords: {
                create: {
                  officerId: regionalOfficer.id,
                  decision: 'REQUEST_INFORMATION',
                  remarks: spec.officerRemarks || 'Updated 7/12 requested.',
                },
              },
            }
          : {}),
        statusHistory: { create: statusHistory },
      },
    });

    if (spec.appStatus === 'APPROVED' && ulpin) {
      await appendLedgerBlock({
        actorId: regionalOfficer.id,
        actorRole: 'VERIFICATION_OFFICER',
        eventType: 'PROPERTY_VERIFICATION_APPROVED',
        entityType: 'PROPERTY',
        entityId: property.id,
        ulpin,
        payload: {
          applicationNumber: spec.applicationNumber,
          surveyNumber: spec.surveyNumber,
          village: spec.village,
          district: spec.district,
          ulpin,
        },
        summary: `${spec.district} (${spec.village}) Survey ${spec.surveyNumber} verified • ULPIN ${ulpin}`,
      });
    }

    if (spec.sanctionedBandhkam && ulpin) {
      const existingBp = await prisma.buildingPermission.findUnique({
        where: { permitNumber: spec.sanctionedBandhkam.permitNumber },
      });
      if (!existingBp) {
        const setbacks = {
          frontMeters: 4.5,
          rearMeters: 3.0,
          leftMeters: 2.5,
          rightMeters: 2.5,
        };
        const greenCompliance = {
          rainwaterHarvesting: true,
          solarRooftop: true,
          sewageTreatment: true,
        };
        const dcr = evaluateBuildingDcrRules({
          plotAreaSqm: Number(areaSqm.toFixed(2)),
          proposedBuiltUpAreaSqm: 1450,
          groundCoverageSqm: 520,
          numberOfFloors: 4,
          buildingHeightMeters: 13.0,
          abuttingRoadWidthMeters: 12,
          setbacks,
          greenCompliance,
          constructionType: 'NEW_RESIDENTIAL',
          landUseType: spec.landUseType,
          occupancyClass: 'CLASS_I',
          encumbranceStatus: spec.encumbranceStatus,
        });

        await prisma.buildingPermission.create({
          data: {
            permitNumber: spec.sanctionedBandhkam.permitNumber,
            propertyId: property.id,
            applicantId: owner.id,
            projectTitle: spec.sanctionedBandhkam.projectTitle,
            constructionType: 'NEW_RESIDENTIAL',
            plotAreaSqm: Number(areaSqm.toFixed(2)),
            proposedBuiltUpAreaSqm: 1450,
            groundCoverageSqm: 520,
            proposedFsi: dcr.proposedFsi,
            permissibleFsi: dcr.permissibleFsi,
            numberOfFloors: 4,
            buildingHeightMeters: 13.0,
            abuttingRoadWidthMeters: 12,
            setbacks,
            architectName: spec.sanctionedBandhkam.architectName,
            architectLicenseNo: spec.sanctionedBandhkam.architectLicenseNo,
            greenCompliance,
            developmentFeeInr: dcr.developmentFeeInr,
            dcrComplianceReport: dcr as unknown as object,
            aiScrutinyReport: {
              engine: 'DETERMINISTIC_FALLBACK',
              trustScore: 95,
              riskLevel: 'LOW',
              extractedMetadata: {
                surveyNumberFound: spec.surveyNumber,
                areaMentioned: `${areaSqm.toFixed(1)} sq.m`,
                architectVerified: true,
                documentCountAnalyzed: 1,
              },
              discrepancies: [],
              recommendations: ['Full UDCPR G+3 compliance and Occupancy Certificate issued.'],
              executiveBrief: `Sanctioned G+3 project on Survey ${spec.surveyNumber} (${spec.village}, ${spec.district}). Occupancy Certificate active.`,
              analyzedAt: now.toISOString(),
            },
            supportingDocIds: [doc.id],
            status: 'OCCUPANCY_GRANTED',
            reviewedById: regionalOfficer.id,
            approvedById: admin.id,
            officerRemarks: 'Plinth & final structural inspection verified.',
            authorityRemarks: 'Occupancy Certificate (OC) granted under UDCPR.',
            ccIssuedAt: new Date(now.getTime() - 45 * 86400000),
            ocIssuedAt: now,
          },
        });
      }
    }

    let buffered: Feature<Polygon | MultiPolygon> | null = null;
    try {
      buffered = buffer(poly, BUFFER_METERS, { units: 'meters' }) || null;
    } catch {
      buffered = null;
    }
    existingPolys.push({ surveyNumber: spec.surveyNumber, poly, buffered });
    createdCount += 1;
    console.log(
      `✅ Added ${spec.district} (${spec.village}) Survey ${spec.surveyNumber} [${spec.appStatus}]`
    );
  }

  console.log('\n📊 Multi-City Batch Seed Summary:');
  console.log(`   Inserted : ${createdCount}`);
  console.log(`   Skipped  : ${skippedCount}`);
}

main()
  .catch((err) => {
    console.error('❌ Multi-city batch seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
