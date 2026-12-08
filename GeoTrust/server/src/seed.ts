import 'dotenv/config';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from './config/database';

function buildSeedPdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const contentLines = [title, subtitle, ...lines];
  const streamOps = [
    'BT',
    '/F1 12 Tf',
    '50 740 Td',
    ...contentLines.map((line, idx) =>
      idx === 0 ? `(${esc(line)}) Tj` : `0 -22 Td (${esc(line)}) Tj`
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

async function resetDatabaseForCleanSeed() {
  // Clean transactional tables in dependency order so old demo accounts/parcels are wiped cleanly
  await prisma.applicationDocument.deleteMany();
  await prisma.verificationRecord.deleteMany();
  await prisma.applicationStatusHistory.deleteMany();
  await prisma.ownershipTransfer.deleteMany();
  await prisma.application.deleteMany();
  await prisma.document.deleteMany();
  await prisma.governmentAcquisition.deleteMany();
  await prisma.roadCorridor.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.property.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  await resetDatabaseForCleanSeed();

  const [adminHash, officerHash, citizenHash] = await Promise.all([
    bcrypt.hash('Admin@1234', 12),
    bcrypt.hash('Officer@1234', 12),
    bcrypt.hash('Citizen@1234', 12),
  ]);

  const now = new Date();
  const makeKycHash = (email: string) =>
    crypto
      .createHash('sha256')
      .update(`geotrust-kyc:${email}:${now.toISOString()}`)
      .digest('hex');

  const admin = await prisma.user.create({
    data: {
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

  const officer = await prisma.user.create({
    data: {
      fullName: 'Rajeshwar Kulkarni (Verification Officer)',
      email: 'officer@geotrust.gov.in',
      phone: '+91 9000000002',
      passwordHash: officerHash,
      role: 'VERIFICATION_OFFICER',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
      kycReferenceHash: makeKycHash('officer@geotrust.gov.in'),
    },
  });

  const rohan = await prisma.user.create({
    data: {
      fullName: 'Rohan Deshmukh',
      email: 'rohan.deshmukh@citizen.in',
      phone: '+91 9822001101',
      passwordHash: citizenHash,
      role: 'USER',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
      kycReferenceHash: makeKycHash('rohan.deshmukh@citizen.in'),
    },
  });

  const priya = await prisma.user.create({
    data: {
      fullName: 'Priya Kulkarni',
      email: 'priya.kulkarni@citizen.in',
      phone: '+91 9822001102',
      passwordHash: citizenHash,
      role: 'USER',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
      kycReferenceHash: makeKycHash('priya.kulkarni@citizen.in'),
    },
  });

  const amit = await prisma.user.create({
    data: {
      fullName: 'Amit Patil',
      email: 'amit.patil@citizen.in',
      phone: '+91 9822001103',
      passwordHash: citizenHash,
      role: 'USER',
      isActive: true,
      isKycVerified: true,
      kycProvider: 'DIGILOCKER_SANDBOX',
      kycVerifiedAt: now,
      kycReferenceHash: makeKycHash('amit.patil@citizen.in'),
    },
  });

  const sneha = await prisma.user.create({
    data: {
      fullName: 'Sneha Joshi',
      email: 'sneha.joshi@citizen.in',
      phone: '+91 9822001104',
      passwordHash: citizenHash,
      role: 'USER',
      isActive: true,
      isKycVerified: false,
    },
  });

  // Seed clean adjacent parcels in Pirangut, Mulshi (Pune, Maharashtra) with valid polygons
  const rohanParcel = await prisma.property.create({
    data: {
      ownerId: rohan.id,
      createdById: rohan.id,
      surveyNumber: '142/A-1',
      propertyType: 'AGRICULTURAL',
      area: 2.25,
      areaUnit: 'ACRES',
      address: 'Gat 142/A-1, Pirangut Phata, Mulshi Road',
      village: 'Pirangut',
      taluka: 'Mulshi',
      district: 'Pune',
      state: 'Maharashtra',
      pincode: '412115',
      latitude: 18.5108,
      longitude: 73.6815,
      boundary: [
        [18.5112, 73.681],
        [18.5112, 73.682],
        [18.5104, 73.682],
        [18.5104, 73.681],
      ],
    },
  });

  const priyaParcel = await prisma.property.create({
    data: {
      ownerId: priya.id,
      createdById: priya.id,
      surveyNumber: '142/B-2',
      propertyType: 'RESIDENTIAL',
      area: 1.5,
      areaUnit: 'ACRES',
      address: 'Plot 142/B-2, Near Gram Panchayat, Pirangut',
      village: 'Pirangut',
      taluka: 'Mulshi',
      district: 'Pune',
      state: 'Maharashtra',
      pincode: '412115',
      latitude: 18.5108,
      longitude: 73.6826,
      boundary: [
        [18.5112, 73.6821],
        [18.5112, 73.6831],
        [18.5104, 73.6831],
        [18.5104, 73.6821],
      ],
    },
  });

  const amitParcel = await prisma.property.create({
    data: {
      ownerId: amit.id,
      createdById: amit.id,
      surveyNumber: '143/C-1',
      propertyType: 'COMMERCIAL',
      area: 1.8,
      areaUnit: 'ACRES',
      address: 'Survey 143/C-1, Paud-Pirangut Corridor',
      village: 'Pirangut',
      taluka: 'Mulshi',
      district: 'Pune',
      state: 'Maharashtra',
      pincode: '412115',
      latitude: 18.5098,
      longitude: 73.6815,
      boundary: [
        [18.5103, 73.681],
        [18.5103, 73.682],
        [18.5093, 73.682],
        [18.5093, 73.681],
      ],
    },
  });

  // Seed documents with real valid non-empty PDF fileData bytes
  const rohanSatbaraPdf = buildSeedPdfBuffer(
    'GeoTrust Land Governance - 7/12 Extract (Satbara)',
    'Revenue Department, Taluka Mulshi, District Pune',
    [
      'Survey / Gat No.: 142/A-1 | Village: Pirangut',
      'Registered Occupant (Bhogvatadar): Rohan Deshmukh',
      'Area: 2.25 Acres (90 Guntha) | Class I Tenure',
      'Status: Verified Digital Land Record',
    ]
  );

  const rohanDeedPdf = buildSeedPdfBuffer(
    'GeoTrust Land Governance - Registered Sale Deed (Index II)',
    'Sub-Registrar Mulshi, Pune',
    [
      'Survey / Gat No.: 142/A-1',
      'Purchaser: Rohan Deshmukh (DigiLocker KYC Verified)',
      'Document Type: OWNERSHIP_DOCUMENT',
    ]
  );

  const priyaSatbaraPdf = buildSeedPdfBuffer(
    'GeoTrust Land Governance - Property Card / 7/12',
    'Taluka Mulshi, District Pune',
    [
      'Survey No.: 142/B-2 | Village: Pirangut',
      'Owner: Priya Kulkarni (DigiLocker KYC Verified)',
      'Area: 1.50 Acres (60 Guntha)',
    ]
  );

  const amitRecordPdf = buildSeedPdfBuffer(
    'GeoTrust Land Governance - 7/12 Extract',
    'Taluka Mulshi, District Pune',
    [
      'Survey No.: 143/C-1 | Village: Pirangut',
      'Owner: Amit Patil | Area: 1.80 Acres',
    ]
  );

  const [rohanDoc1, rohanDoc2, priyaDoc1, amitDoc1] = await Promise.all([
    prisma.document.create({
      data: {
        propertyId: rohanParcel.id,
        uploadedById: rohan.id,
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_142_A1_Pirangut.pdf',
        storagePath: 'postgres',
        mimeType: 'application/pdf',
        fileSize: BigInt(rohanSatbaraPdf.length),
        fileData: rohanSatbaraPdf,
        reviewStatus: 'ACCEPTED',
        reviewRemarks: '7/12 extract matches Mulshi revenue records.',
      },
    }),
    prisma.document.create({
      data: {
        propertyId: rohanParcel.id,
        uploadedById: rohan.id,
        documentType: 'OWNERSHIP_DOCUMENT',
        fileName: 'SaleDeed_Index2_142_A1.pdf',
        storagePath: 'postgres',
        mimeType: 'application/pdf',
        fileSize: BigInt(rohanDeedPdf.length),
        fileData: rohanDeedPdf,
        reviewStatus: 'ACCEPTED',
        reviewRemarks: 'Registered sale deed verified.',
      },
    }),
    prisma.document.create({
      data: {
        propertyId: priyaParcel.id,
        uploadedById: priya.id,
        documentType: 'PROPERTY_RECORD',
        fileName: 'PropertyCard_142_B2.pdf',
        storagePath: 'postgres',
        mimeType: 'application/pdf',
        fileSize: BigInt(priyaSatbaraPdf.length),
        fileData: priyaSatbaraPdf,
        reviewStatus: 'ACCEPTED',
      },
    }),
    prisma.document.create({
      data: {
        propertyId: amitParcel.id,
        uploadedById: amit.id,
        documentType: 'PROPERTY_RECORD',
        fileName: 'Satbara_143_C1.pdf',
        storagePath: 'postgres',
        mimeType: 'application/pdf',
        fileSize: BigInt(amitRecordPdf.length),
        fileData: amitRecordPdf,
        reviewStatus: 'PENDING',
      },
    }),
  ]);

  // Approved application for Rohan (enables Certificate & Transfers immediately)
  await prisma.application.create({
    data: {
      applicationNumber: 'GT-2026-10421',
      propertyId: rohanParcel.id,
      applicantId: rohan.id,
      assignedOfficerId: officer.id,
      status: 'APPROVED',
      applicationType: 'PROPERTY_VERIFICATION',
      applicantRemarks: 'Initial verification for Survey 142/A-1 Pirangut.',
      applicationDocuments: {
        create: [
          { documentId: rohanDoc1.id },
          { documentId: rohanDoc2.id },
        ],
      },
      verificationRecords: {
        create: {
          officerId: officer.id,
          decision: 'APPROVED',
          remarks:
            'Satellite polygon boundaries align with Pirangut survey map and 7/12 extract.',
        },
      },
      statusHistory: {
        create: [
          {
            changedById: rohan.id,
            newStatus: 'SUBMITTED',
            remarks: 'Application submitted by citizen.',
          },
          {
            changedById: admin.id,
            previousStatus: 'SUBMITTED',
            newStatus: 'UNDER_REVIEW',
            remarks: `Assigned to ${officer.fullName}`,
          },
          {
            changedById: officer.id,
            previousStatus: 'UNDER_REVIEW',
            newStatus: 'APPROVED',
            remarks:
              'Satellite polygon boundaries align with Pirangut survey map and 7/12 extract.',
          },
        ],
      },
    },
  });

  // Approved application for Priya
  await prisma.application.create({
    data: {
      applicationNumber: 'GT-2026-10422',
      propertyId: priyaParcel.id,
      applicantId: priya.id,
      assignedOfficerId: officer.id,
      status: 'APPROVED',
      applicationType: 'PROPERTY_VERIFICATION',
      applicantRemarks: 'Residential plot clearance for Survey 142/B-2.',
      applicationDocuments: {
        create: [{ documentId: priyaDoc1.id }],
      },
      verificationRecords: {
        create: {
          officerId: officer.id,
          decision: 'APPROVED',
          remarks: 'Verified plot boundaries and Property Card.',
        },
      },
      statusHistory: {
        create: [
          {
            changedById: priya.id,
            newStatus: 'SUBMITTED',
            remarks: 'Application submitted by citizen.',
          },
          {
            changedById: officer.id,
            previousStatus: 'SUBMITTED',
            newStatus: 'APPROVED',
            remarks: 'Verified plot boundaries and Property Card.',
          },
        ],
      },
    },
  });

  // Under Review application for Amit (so Officer Queue has live pending work)
  await prisma.application.create({
    data: {
      applicationNumber: 'GT-2026-10423',
      propertyId: amitParcel.id,
      applicantId: amit.id,
      assignedOfficerId: officer.id,
      status: 'UNDER_REVIEW',
      applicationType: 'PROPERTY_VERIFICATION',
      applicantRemarks: 'Commercial parcel verification request.',
      applicationDocuments: {
        create: [{ documentId: amitDoc1.id }],
      },
      statusHistory: {
        create: [
          {
            changedById: amit.id,
            newStatus: 'SUBMITTED',
            remarks: 'Application submitted by citizen.',
          },
          {
            changedById: admin.id,
            previousStatus: 'SUBMITTED',
            newStatus: 'UNDER_REVIEW',
            remarks: `Assigned to ${officer.fullName}`,
          },
        ],
      },
    },
  });

  console.log('✅ Clean presentation seed applied successfully:');
  console.log('   ADMIN: admin@geotrust.gov.in');
  console.log('   OFFICER: officer@geotrust.gov.in');
  console.log(
    `   CITIZENS: rohan.deshmukh@citizen.in, priya.kulkarni@citizen.in, amit.patil@citizen.in, ${sneha.email} (Unverified)`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
