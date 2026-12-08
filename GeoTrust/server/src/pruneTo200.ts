import 'dotenv/config';
import { booleanIntersects } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import prisma from './config/database';
import {
  normalizeBoundaryPoints,
  toClosedGeoJsonPolygon,
} from './utils/spatialOverlap';

const TARGET_TOTAL_PARCELS = 200;

const CORE_SURVEY_NUMBERS = new Set(
  [
    '31/6/2',
    '31/5/9',
    '31/5/4',
    '31/5/1',
    '31/6/5',
    '32/1/2',
    '34/1/3',
    '31/5/7',
    '32/2/4',
    '33/1/A',
    '31/6/1',
    '33/2/B',
    '34/2/1',
    '142/A-1',
    '142/B-2',
    '143/C-1',
    'IMP-201/A',
    'IMP-202/E',
  ].map((s) => s.trim().toLowerCase())
);

async function main() {
  const [allProperties, acquisitions] = await Promise.all([
    prisma.property.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        surveyNumber: true,
        district: true,
        village: true,
        encumbranceStatus: true,
        boundary: true,
        createdAt: true,
        _count: {
          select: {
            buildingPermissions: true,
            acquisitionClaims: true,
          },
        },
      },
    }),
    prisma.governmentAcquisition.findMany({
      select: { id: true, acquisitionPolygon: true },
    }),
  ]);

  const initialCount = allProperties.length;
  console.log(`📊 Initial Property count in database: ${initialCount}`);

  if (initialCount <= TARGET_TOTAL_PARCELS) {
    console.log(
      `✅ Database already has ${initialCount} <= ${TARGET_TOTAL_PARCELS} properties. No pruning needed.`
    );
    return;
  }

  // Parse existing GovernmentAcquisition polygons so any impacted parcel is also protected
  const acqPolygons: Array<Feature<Polygon | MultiPolygon>> = [];
  for (const acq of acquisitions) {
    const geom = acq.acquisitionPolygon as unknown as
      | Polygon
      | MultiPolygon
      | null;
    if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
      acqPolygons.push({
        type: 'Feature',
        properties: {},
        geometry: geom,
      });
    }
  }

  const protectedIds = new Set<string>();
  const remainingCandidates: typeof allProperties = [];

  for (const prop of allProperties) {
    const surveyKey = prop.surveyNumber.trim().toLowerCase();
    const isCore = CORE_SURVEY_NUMBERS.has(surveyKey);
    const hasPermit = prop._count.buildingPermissions > 0;
    const hasAcqClaim = prop._count.acquisitionClaims > 0;
    const hasEncumbrance = (prop.encumbranceStatus || 'CLEAR') !== 'CLEAR';

    let intersectsAcq = false;
    if (!isCore && !hasPermit && !hasAcqClaim && !hasEncumbrance && acqPolygons.length > 0) {
      const poly = toClosedGeoJsonPolygon(normalizeBoundaryPoints(prop.boundary));
      if (poly) {
        intersectsAcq = acqPolygons.some((ap) => {
          try {
            return booleanIntersects(poly, ap);
          } catch {
            return false;
          }
        });
      }
    }

    if (isCore || hasPermit || hasAcqClaim || hasEncumbrance || intersectsAcq) {
      protectedIds.add(prop.id);
    } else {
      remainingCandidates.push(prop);
    }
  }

  console.log(`🔒 Protected core/permit/claim/encumbered parcels: ${protectedIds.size}`);

  if (protectedIds.size > TARGET_TOTAL_PARCELS) {
    console.warn(
      `⚠️ Protected parcels (${protectedIds.size}) exceed target ${TARGET_TOTAL_PARCELS}. Keeping all protected parcels and deleting only unprotected parcels.`
    );
  }

  const extraSlotsNeeded = Math.max(0, TARGET_TOTAL_PARCELS - protectedIds.size);

  // Distribute remaining slots evenly across districts & village zones using round-robin buckets
  const zoneBuckets = new Map<string, typeof allProperties>();
  for (const cand of remainingCandidates) {
    const districtKey = (cand.district || 'Other').trim().toLowerCase();
    const villageKey = (cand.village || 'General').trim().toLowerCase();
    const bucketKey = `${districtKey}::${villageKey}`;
    const list = zoneBuckets.get(bucketKey) || [];
    list.push(cand);
    zoneBuckets.set(bucketKey, list);
  }

  // Group zone keys by district first so Nashik, Pune, and other districts interleave evenly
  const byDistrict = new Map<string, string[]>();
  for (const key of zoneBuckets.keys()) {
    const district = key.split('::')[0];
    const keys = byDistrict.get(district) || [];
    keys.push(key);
    byDistrict.set(district, keys);
  }

  const orderedBucketKeys: string[] = [];
  const districtLists = Array.from(byDistrict.values());
  let maxZones = 0;
  for (const l of districtLists) maxZones = Math.max(maxZones, l.length);
  for (let i = 0; i < maxZones; i += 1) {
    for (const l of districtLists) {
      if (i < l.length) orderedBucketKeys.push(l[i]);
    }
  }

  const keptExtraIds = new Set<string>();
  let progress = true;
  while (keptExtraIds.size < extraSlotsNeeded && progress) {
    progress = false;
    for (const key of orderedBucketKeys) {
      if (keptExtraIds.size >= extraSlotsNeeded) break;
      const bucket = zoneBuckets.get(key);
      if (bucket && bucket.length > 0) {
        const picked = bucket.shift()!;
        keptExtraIds.add(picked.id);
        progress = true;
      }
    }
  }

  const keepIds = new Set<string>([...protectedIds, ...keptExtraIds]);
  const deletePropertyIds = allProperties
    .filter((p) => !keepIds.has(p.id))
    .map((p) => p.id);

  console.log(
    `🧹 Pruning ${deletePropertyIds.length} excess parcels (keeping ${keepIds.size})...`
  );

  if (deletePropertyIds.length > 0) {
    // Delete in clean batches inside a transaction so PostgreSQL handles everything atomically with zero orphans
    await prisma.$transaction(
      async (tx) => {
        const apps = await tx.application.findMany({
          where: { propertyId: { in: deletePropertyIds } },
          select: { id: true },
        });
        const deleteAppIds = apps.map((a) => a.id);

        const docs = await tx.document.findMany({
          where: { propertyId: { in: deletePropertyIds } },
          select: { id: true },
        });
        const deleteDocIds = docs.map((d) => d.id);

        if (deleteAppIds.length > 0 || deleteDocIds.length > 0) {
          await tx.applicationDocument.deleteMany({
            where: {
              OR: [
                ...(deleteAppIds.length > 0
                  ? [{ applicationId: { in: deleteAppIds } }]
                  : []),
                ...(deleteDocIds.length > 0
                  ? [{ documentId: { in: deleteDocIds } }]
                  : []),
              ],
            },
          });
        }

        if (deleteAppIds.length > 0) {
          await tx.verificationRecord.deleteMany({
            where: { applicationId: { in: deleteAppIds } },
          });
          await tx.applicationStatusHistory.deleteMany({
            where: { applicationId: { in: deleteAppIds } },
          });
          await tx.application.deleteMany({
            where: { id: { in: deleteAppIds } },
          });
        }

        if (deleteDocIds.length > 0) {
          await tx.document.deleteMany({
            where: { id: { in: deleteDocIds } },
          });
        }

        const ledgerEntityIds = [
          ...deletePropertyIds,
          ...deleteAppIds,
          ...deleteDocIds,
        ];
        if (ledgerEntityIds.length > 0) {
          await tx.ledgerBlock.deleteMany({
            where: { entityId: { in: ledgerEntityIds } },
          });
        }

        await tx.property.deleteMany({
          where: { id: { in: deletePropertyIds } },
        });
      },
      { timeout: 60000 }
    );
  }

  const finalCount = await prisma.property.count();
  const byDist = await prisma.property.groupBy({
    by: ['district'],
    _count: { _all: true },
  });

  console.log(`✅ Pruning complete! Final Property count: ${finalCount}`);
  console.log('📍 District distribution:', JSON.stringify(byDist));
}

main()
  .catch((err) => {
    console.error('❌ Prune script failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
