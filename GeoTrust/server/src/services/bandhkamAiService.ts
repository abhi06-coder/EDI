import { GoogleGenAI } from '@google/genai';

export interface SetbackSpec {
  frontMeters: number;
  rearMeters: number;
  leftMeters: number;
  rightMeters: number;
}

export interface GreenComplianceSpec {
  rainwaterHarvesting: boolean;
  solarRooftop: boolean;
  sewageTreatment: boolean;
}

export interface DcrCheckItem {
  code: string;
  label: string;
  passed: boolean;
  actual: string;
  required: string;
  severity: 'PASS' | 'WARNING' | 'BLOCKER';
}

export interface DcrComplianceReport {
  permissibleFsi: number;
  proposedFsi: number;
  fsiPassed: boolean;
  groundCoveragePercent: number;
  maxGroundCoveragePercent: number;
  coveragePassed: boolean;
  setbacksPassed: boolean;
  heightPassed: boolean;
  maxPermissibleHeightMeters: number;
  rainwaterPassed: boolean;
  naOrderRequired: boolean;
  encumbranceClear: boolean;
  overallDcrPassed: boolean;
  developmentFeeInr: number;
  checks: DcrCheckItem[];
}

export interface AiScrutinyReport {
  engine: 'GEMINI_MULTIMODAL' | 'DETERMINISTIC_FALLBACK';
  trustScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  extractedMetadata: {
    surveyNumberFound: string;
    areaMentioned: string;
    architectVerified: boolean;
    documentCountAnalyzed: number;
  };
  discrepancies: string[];
  recommendations: string[];
  executiveBrief: string;
  analyzedAt: string;
}

export interface DcrInput {
  plotAreaSqm: number;
  proposedBuiltUpAreaSqm: number;
  groundCoverageSqm: number;
  numberOfFloors: number;
  buildingHeightMeters: number;
  abuttingRoadWidthMeters: number;
  setbacks: SetbackSpec;
  greenCompliance: GreenComplianceSpec;
  constructionType: string;
  landUseType: string;
  occupancyClass: string;
  encumbranceStatus: string;
}

export function evaluateBuildingDcrRules(input: DcrInput): DcrComplianceReport {
  const {
    plotAreaSqm,
    proposedBuiltUpAreaSqm,
    groundCoverageSqm,
    buildingHeightMeters,
    abuttingRoadWidthMeters,
    setbacks,
    greenCompliance,
    constructionType,
    landUseType,
    occupancyClass,
    encumbranceStatus,
  } = input;

  // UDCPR-aligned base FSI by abutting road width
  let permissibleFsi = 1.1;
  if (abuttingRoadWidthMeters >= 18) permissibleFsi = 2.5;
  else if (abuttingRoadWidthMeters >= 12) permissibleFsi = 2.0;
  else if (abuttingRoadWidthMeters >= 9) permissibleFsi = 1.5;

  if (
    (landUseType === 'NA_COMMERCIAL' || landUseType === 'INDUSTRIAL') &&
    abuttingRoadWidthMeters >= 12
  ) {
    permissibleFsi = Math.min(2.75, Number((permissibleFsi + 0.25).toFixed(2)));
  }

  const safePlot = Math.max(1, plotAreaSqm);
  const proposedFsi = Number((proposedBuiltUpAreaSqm / safePlot).toFixed(2));
  const fsiPassed = proposedFsi <= permissibleFsi;

  const groundCoveragePercent = Number(
    ((groundCoverageSqm / safePlot) * 100).toFixed(2)
  );
  const maxGroundCoveragePercent =
    constructionType === 'COMMERCIAL_BUILDING' ||
    constructionType === 'INDUSTRIAL_SHED'
      ? 60
      : 50;
  const coveragePassed = groundCoveragePercent <= maxGroundCoveragePercent;

  const minFront = abuttingRoadWidthMeters >= 12 ? 4.5 : 3.0;
  const setbacksPassed =
    setbacks.frontMeters >= minFront &&
    setbacks.rearMeters >= 1.5 &&
    setbacks.leftMeters >= 1.5 &&
    setbacks.rightMeters >= 1.5;

  const maxPermissibleHeightMeters = Number(
    Math.min(45, abuttingRoadWidthMeters * 1.5 + 3.0).toFixed(1)
  );
  const heightPassed = buildingHeightMeters <= maxPermissibleHeightMeters;

  const rainwaterRequired = safePlot >= 300;
  const rainwaterPassed = !rainwaterRequired || Boolean(greenCompliance.rainwaterHarvesting);

  const naOrderRequired =
    landUseType.startsWith('AGRICULTURAL_') ||
    occupancyClass === 'CLASS_II_RESTRICTED';

  const encumbranceClear = encumbranceStatus === 'CLEAR';

  // Municipal scrutiny + development charges (₹)
  let ratePerSqm = 150;
  if (
    constructionType === 'COMMERCIAL_BUILDING' ||
    constructionType === 'INDUSTRIAL_SHED'
  ) {
    ratePerSqm = 275;
  } else if (constructionType === 'EXTENSION_RENOVATION') {
    ratePerSqm = 90;
  } else if (constructionType === 'COMPOUND_WALL') {
    ratePerSqm = 25;
  }
  const scrutinyFee = 2500;
  const developmentFeeInr = Math.round(
    proposedBuiltUpAreaSqm * ratePerSqm + scrutinyFee
  );

  const checks: DcrCheckItem[] = [
    {
      code: 'UDCPR_FSI',
      label: 'Floor Space Index (FSI)',
      passed: fsiPassed,
      actual: `${proposedFsi}`,
      required: `<= ${permissibleFsi} (Road ${abuttingRoadWidthMeters}m)`,
      severity: fsiPassed ? 'PASS' : 'BLOCKER',
    },
    {
      code: 'GROUND_COVERAGE',
      label: 'Ground Coverage %',
      passed: coveragePassed,
      actual: `${groundCoveragePercent}%`,
      required: `<= ${maxGroundCoveragePercent}%`,
      severity: coveragePassed ? 'PASS' : 'BLOCKER',
    },
    {
      code: 'SETBACKS',
      label: 'Marginal Open Spaces (Setbacks)',
      passed: setbacksPassed,
      actual: `F:${setbacks.frontMeters}m R:${setbacks.rearMeters}m L:${setbacks.leftMeters}m Rt:${setbacks.rightMeters}m`,
      required: `Front >= ${minFront}m, Rear/Sides >= 1.5m`,
      severity: setbacksPassed ? 'PASS' : 'BLOCKER',
    },
    {
      code: 'BUILDING_HEIGHT',
      label: 'Height vs Road Width Envelope',
      passed: heightPassed,
      actual: `${buildingHeightMeters} m`,
      required: `<= ${maxPermissibleHeightMeters} m`,
      severity: heightPassed ? 'PASS' : 'WARNING',
    },
    {
      code: 'RAINWATER_GREEN',
      label: 'Rainwater Harvesting Norm',
      passed: rainwaterPassed,
      actual: greenCompliance.rainwaterHarvesting ? 'Included' : 'Not Included',
      required: rainwaterRequired ? 'Mandatory (>= 300 sq.m plot)' : 'Optional',
      severity: rainwaterPassed ? 'PASS' : 'WARNING',
    },
    {
      code: 'ENCUMBRANCE_LOCK',
      label: 'Title & Encumbrance Shield',
      passed: encumbranceClear,
      actual: encumbranceStatus,
      required: 'CLEAR',
      severity: encumbranceClear ? 'PASS' : 'BLOCKER',
    },
  ];

  const overallDcrPassed =
    fsiPassed && coveragePassed && setbacksPassed && encumbranceClear;

  return {
    permissibleFsi,
    proposedFsi,
    fsiPassed,
    groundCoveragePercent,
    maxGroundCoveragePercent,
    coveragePassed,
    setbacksPassed,
    heightPassed,
    maxPermissibleHeightMeters,
    rainwaterPassed,
    naOrderRequired,
    encumbranceClear,
    overallDcrPassed,
    developmentFeeInr,
    checks,
  };
}

export interface AttachedDocForAi {
  id: string;
  fileName: string;
  documentType: string;
  mimeType: string;
  fileData?: Buffer | Uint8Array | null;
}

function buildDeterministicAiFallback(params: {
  surveyNumber: string;
  projectTitle: string;
  plotAreaSqm: number;
  architectName: string;
  architectLicenseNo: string;
  dcr: DcrComplianceReport;
  docs: AttachedDocForAi[];
  landUseType: string;
  occupancyClass: string;
}): AiScrutinyReport {
  const {
    surveyNumber,
    projectTitle,
    plotAreaSqm,
    architectLicenseNo,
    dcr,
    docs,
    landUseType,
    occupancyClass,
  } = params;

  const discrepancies: string[] = [];
  const recommendations: string[] = [];
  let score = 96;

  if (!dcr.fsiPassed) {
    score -= 22;
    discrepancies.push(
      `Proposed FSI (${dcr.proposedFsi}) exceeds UDCPR limit (${dcr.permissibleFsi}) for abutting road width.`
    );
    recommendations.push(
      'Reduce proposed built-up area or acquire Transferable Development Rights (TDR).'
    );
  }
  if (!dcr.coveragePassed) {
    score -= 15;
    discrepancies.push(
      `Ground coverage (${dcr.groundCoveragePercent}%) exceeds maximum ${dcr.maxGroundCoveragePercent}%.`
    );
  }
  if (!dcr.setbacksPassed) {
    score -= 15;
    discrepancies.push(
      'Minimum front/side/rear marginal setback clearances do not meet UDCPR norms.'
    );
    recommendations.push(
      'Revise architectural site plan to preserve required fire & ventilation setbacks.'
    );
  }
  if (!dcr.heightPassed) {
    score -= 10;
    discrepancies.push(
      `Building height exceeds ${dcr.maxPermissibleHeightMeters}m envelope for abutting road width.`
    );
  }
  if (!dcr.rainwaterPassed) {
    score -= 8;
    discrepancies.push(
      'Rainwater harvesting pit is mandatory for plots >= 300 sq.m.'
    );
    recommendations.push(
      'Include rainwater harvesting & recharge pit details in the revised plan.'
    );
  }
  if (!dcr.encumbranceClear) {
    score -= 35;
    discrepancies.push(
      'Active mortgage, court stay, or government acquisition freeze blocks sanction.'
    );
  }

  const docTypes = new Set(docs.map((d) => d.documentType));
  if (dcr.naOrderRequired && !docTypes.has('NA_ORDER')) {
    score -= 18;
    discrepancies.push(
      `Parcel is ${landUseType} / ${occupancyClass} without an uploaded Collector NA Order / NOC.`
    );
    recommendations.push(
      'Attach District Collector Non-Agricultural (NA) conversion order before Commencement Certificate.'
    );
  }
  if (docs.length > 0 && !docTypes.has('BUILDING_PLAN')) {
    recommendations.push(
      'Ensure scaled architectural floor & elevation plan PDF (BUILDING_PLAN) is attached.'
    );
  }

  const architectVerified = architectLicenseNo.trim().length >= 5;
  if (!architectVerified) {
    score -= 10;
    discrepancies.push('Architect COA / Municipal license number appears incomplete.');
  }

  score = Math.max(10, Math.min(100, score));
  const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' =
    score >= 80 ? 'LOW' : score >= 55 ? 'MEDIUM' : 'HIGH';

  if (recommendations.length === 0) {
    recommendations.push(
      'All automated UDCPR FSI, setback, and title checks passed. Proceed to Officer site inspection.'
    );
  }

  return {
    engine: 'DETERMINISTIC_FALLBACK',
    trustScore: score,
    riskLevel,
    extractedMetadata: {
      surveyNumberFound: surveyNumber,
      areaMentioned: `${plotAreaSqm.toFixed(2)} sq.m`,
      architectVerified,
      documentCountAnalyzed: docs.length,
    },
    discrepancies,
    recommendations,
    executiveBrief: `Automated DCR & Spatial Scrutiny for "${projectTitle}" (Survey ${surveyNumber}): Trust Score ${score}/100 (${riskLevel} Risk). Proposed FSI ${dcr.proposedFsi}/${dcr.permissibleFsi}, ${docs.length} document(s) checked.`,
    analyzedAt: new Date().toISOString(),
  };
}

export async function runAiBandhkamScrutiny(params: {
  surveyNumber: string;
  projectTitle: string;
  constructionType: string;
  plotAreaSqm: number;
  proposedBuiltUpAreaSqm: number;
  architectName: string;
  architectLicenseNo: string;
  landUseType: string;
  occupancyClass: string;
  dcr: DcrComplianceReport;
  docs: AttachedDocForAi[];
}): Promise<AiScrutinyReport> {
  const fallback = buildDeterministicAiFallback(params);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return fallback;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [
      {
        text: `You are the GeoTrust Building Plan Scrutiny Engine (UDCPR India).
Evaluate this building permission dossier and attached PDFs/images.
Return ONLY valid JSON matching:
{
  "trustScore": number (0-100),
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "extractedMetadata": {
    "surveyNumberFound": string,
    "areaMentioned": string,
    "architectVerified": boolean
  },
  "discrepancies": string[],
  "recommendations": string[],
  "executiveBrief": string
}

Application Context:
- Project: ${params.projectTitle} (${params.constructionType})
- Registered Survey No: ${params.surveyNumber}
- GIS Plot Area: ${params.plotAreaSqm.toFixed(2)} sq.m
- Proposed Built-Up Area: ${params.proposedBuiltUpAreaSqm.toFixed(2)} sq.m
- Land Use / Tenure: ${params.landUseType} / ${params.occupancyClass}
- Architect: ${params.architectName} (License: ${params.architectLicenseNo})
- DCR Evaluation: FSI ${params.dcr.proposedFsi}/${params.dcr.permissibleFsi} (Pass=${params.dcr.fsiPassed}), GroundCoverage=${params.dcr.groundCoveragePercent}% (Pass=${params.dcr.coveragePassed}), SetbacksPass=${params.dcr.setbacksPassed}, EncumbranceClear=${params.dcr.encumbranceClear}
- Attached Documents: ${params.docs.map((d) => `${d.fileName} (${d.documentType})`).join(', ') || 'None (Pre-Check)'}`,
      },
    ];

    for (const doc of params.docs.slice(0, 3)) {
      if (
        doc.fileData &&
        doc.fileData.length > 0 &&
        doc.fileData.length <= 4 * 1024 * 1024 &&
        (doc.mimeType === 'application/pdf' || doc.mimeType.startsWith('image/'))
      ) {
        parts.push({
          inlineData: {
            mimeType: doc.mimeType,
            data: Buffer.from(doc.fileData).toString('base64'),
          },
        });
      }
    }

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
      contents: [{ role: 'user', parts }],
      config: {
        temperature: 0.2,
        maxOutputTokens: 900,
        responseMimeType: 'application/json',
      },
    });

    const raw = response.text?.trim() || '';
    const parsed = JSON.parse(raw);

    const trustScore =
      typeof parsed.trustScore === 'number'
        ? Math.max(0, Math.min(100, Math.round(parsed.trustScore)))
        : fallback.trustScore;

    const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' =
      parsed.riskLevel === 'LOW' ||
      parsed.riskLevel === 'MEDIUM' ||
      parsed.riskLevel === 'HIGH'
        ? parsed.riskLevel
        : trustScore >= 80
        ? 'LOW'
        : trustScore >= 55
        ? 'MEDIUM'
        : 'HIGH';

    return {
      engine: 'GEMINI_MULTIMODAL',
      trustScore,
      riskLevel,
      extractedMetadata: {
        surveyNumberFound:
          String(parsed.extractedMetadata?.surveyNumberFound || params.surveyNumber),
        areaMentioned:
          String(parsed.extractedMetadata?.areaMentioned || `${params.plotAreaSqm.toFixed(2)} sq.m`),
        architectVerified: Boolean(
          parsed.extractedMetadata?.architectVerified ??
            fallback.extractedMetadata.architectVerified
        ),
        documentCountAnalyzed: params.docs.length,
      },
      discrepancies: Array.isArray(parsed.discrepancies)
        ? parsed.discrepancies.map(String)
        : fallback.discrepancies,
      recommendations: Array.isArray(parsed.recommendations)
        ? parsed.recommendations.map(String)
        : fallback.recommendations,
      executiveBrief:
        typeof parsed.executiveBrief === 'string' && parsed.executiveBrief.trim()
          ? parsed.executiveBrief.trim()
          : fallback.executiveBrief,
      analyzedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn('AI Bandhkam scrutiny fallback activated:', err);
    return fallback;
  }
}
