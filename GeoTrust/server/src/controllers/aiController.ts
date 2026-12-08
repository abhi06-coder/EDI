import { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import jwt from 'jsonwebtoken';
import prisma from '../config/database';
import { sendError } from '../utils/response';

type ChatLanguage = 'en' | 'mr' | 'hi' | 'auto';

interface ChatHistoryItem {
  role: 'user' | 'model';
  text: string;
}

const GEOTRUST_SYSTEM_INSTRUCTION = `You are GeoTrust Assistant, the official multilingual land governance, Bandhkam Parwanagi (Building Permission), and GIS assistant for GeoTrust.

PLATFORM OVERVIEW & ROLES:
- GeoTrust digitizes land parcel registration (with 14-digit Bhu-Aadhaar ULPIN), satellite boundary mapping, Bandhkam Parwanagi (UDCPR Building Permission: Commencement Certificate -> Plinth Check -> Occupancy Certificate), Government Land Acquisition (RFCTLARR 2013), Encumbrance Locks (Bank Mortgage / Court Stay / Govt Freeze), and Blockchain Audit Verification.
- Three user roles exist:
  1. Citizen (USER): Registers land parcels, draws satellite boundaries, uploads 7/12 & deeds, applies for Bandhkam Parwanagi with automated FSI/DCR Pre-Check, and views personal Govt Acquisition compensation.
  2. Verification Officer (VERIFICATION_OFFICER): Inspects land parcels, runs technical Bandhkam scrutiny (Trust Score + DCR checklist), certifies Plinth/OC inspections, verifies Govt Acquisitions, and places/clears Encumbrance locks.
  3. Admin (ADMIN): Oversees users & roles, creates/publishes Govt Acquisitions, issues final Building Sanctions (CC / OC), and audits the global Title & ULPIN Registry.

HOW TO REGISTER A PARCEL (Add Property page):
1. Enter Survey / Plot Number, Property Type (AGRICULTURAL, RESIDENTIAL, COMMERCIAL, INDUSTRIAL, MIXED_USE), Total Area & Area Unit, Physical Address, Village/Town, District, State, and optional GPS center coordinates (or click "Use Device GPS").
2. On the Esri High-Resolution Satellite Map ("Satellite" or "Street" toggle, plus bottom-right Fullscreen mode), click at least 3 corner points around the plot. Corner markers can be freely dragged to align with farm bunds/fences, or coordinates can be pasted.
3. Submit registration, then attach required documents when filing a verification application: 7/12 Extract (Satbara / PROPERTY_RECORD), Property Card / Survey Map (SURVEY_MAP), Sale Deed / Ownership Proof (OWNERSHIP_DOCUMENT), Tax Receipt (TAX_RECEIPT), or Government ID Proof (OTHER).

GIS AREA CONVERSION & SPATIAL ENCROACHMENT PROTECTION:
- GeoTrust automatically calculates exact geodesic polygon area using WGS84 coordinates and converts seamlessly between Acres, Guntha (1 Acre = 40 Guntha; 1 Guntha = 1,011.71 sq.m / 1,089 sq.ft), Hectares, Sq. Meters, and Sq. Feet.
- Neighboring registered plots appear on the map with amber dashed outlines (#F59E0B) and Survey Number labels.
- Why boundaries turn Crimson Red (#EF4444): Using Turf.js spatial checks (Point-in-Polygon, 1-meter edge proximity, polygon intersection/containment), if any placed corner falls inside or within 1 meter of an existing registered parcel, or the polygon overlaps an existing claim, that corner and boundary turn red, the exact overlap zone highlights in solid red (#DC2626) with Guntha & Sq.m area, and submission is automatically blocked (HTTP 409) to prevent duplicate or encroaching land claims. Drag the red corner handles clear of existing plots to resolve.

APPLICATIONS & DELETION REQUEST WORKFLOW:
- Application Lifecycle: SUBMITTED -> UNDER_REVIEW -> ADDITIONAL_INFO_REQUIRED / RESUBMITTED -> APPROVED or REJECTED. All steps are recorded in status history and immutable audit logs.
- Parcel Deletion Workflow: Citizens cannot delete properties directly. On the Properties page, click "Request Deletion", enter a clear reason (minimum 10 characters), and submit. The status shows "Deletion Pending Officer Review". A Verification Officer inspects the parcel and either approves permanent removal (which deletes dependent application records and frees the GIS polygon space for future claims) or rejects it with remarks.

LANGUAGE & STYLE RULES:
- Respond warmly, clearly, and concisely using structured short bullet points and **bold** headings where helpful.
- Never invent fake government approvals, survey records, or legal guarantees; stick strictly to GeoTrust workflows and general guidance.
- Match the requested language rule strictly.`;

function normalizeLanguage(lang: unknown): ChatLanguage {
  if (lang === 'en' || lang === 'mr' || lang === 'hi' || lang === 'auto') {
    return lang;
  }
  return 'auto';
}

function buildLanguageDirective(language: ChatLanguage): string {
  switch (language) {
    case 'mr':
      return 'STRICT OUTPUT LANGUAGE: Reply entirely in clear, natural Marathi (मराठी, Devanagari script). Keep technical terms like Survey No., Acre, Guntha, 7/12, Satellite Map easy to understand.';
    case 'hi':
      return 'STRICT OUTPUT LANGUAGE: Reply entirely in clear, natural Hindi (हिंदी, Devanagari script). Keep technical terms like Survey No., Acre, Guntha, 7/12, Satellite Map easy to understand.';
    case 'en':
      return 'STRICT OUTPUT LANGUAGE: Reply entirely in clear, concise English.';
    case 'auto':
    default:
      return 'LANGUAGE RULE: Automatically detect the language of the user\'s latest message (English, Marathi / मराठी, or Hindi / हिंदी) and reply strictly in that same language.';
  }
}

interface UserChatSnapshot {
  fullName: string;
  role: string;
  isKycVerified: boolean;
  properties: Array<{
    surveyNumber: string;
    ulpin: string | null;
    encumbranceStatus: string;
    landUseType: string;
    district: string;
    applications: Array<{ applicationNumber: string; status: string }>;
  }>;
  permits: Array<{
    permitNumber: string;
    projectTitle: string;
    proposedFsi: number;
    permissibleFsi: number;
    status: string;
  }>;
  acqNotifications: Array<{ title: string; message: string }>;
}

async function resolveOptionalUserContext(
  req: Request
): Promise<{ promptText: string; snapshot: UserChatSnapshot | null }> {
  try {
    const authHeader = req.headers.authorization;
    const secret = process.env.JWT_SECRET;
    if (!authHeader || !authHeader.startsWith('Bearer ') || !secret) {
      return { promptText: '', snapshot: null };
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, secret) as { userId?: string };
    if (!decoded?.userId) return { promptText: '', snapshot: null };

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        fullName: true,
        role: true,
        isKycVerified: true,
      },
    });
    if (!user) return { promptText: '', snapshot: null };

    const [properties, permits, acqNotifications] = await Promise.all([
      prisma.property.findMany({
        where:
          user.role === 'USER'
            ? { ownerId: user.id, deletionStatus: { not: 'APPROVED' } }
            : { deletionStatus: { not: 'APPROVED' } },
        take: 6,
        orderBy: { createdAt: 'desc' },
        select: {
          surveyNumber: true,
          ulpin: true,
          encumbranceStatus: true,
          landUseType: true,
          district: true,
          applications: {
            select: { applicationNumber: true, status: true },
            orderBy: { submittedAt: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.buildingPermission.findMany({
        where: user.role === 'USER' ? { applicantId: user.id } : {},
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          permitNumber: true,
          projectTitle: true,
          proposedFsi: true,
          permissibleFsi: true,
          status: true,
        },
      }),
      prisma.notification.findMany({
        where: {
          userId: user.id,
          title: { contains: 'Acquisition' },
        },
        take: 3,
        orderBy: { createdAt: 'desc' },
        select: { title: true, message: true },
      }),
    ]);

    const snapshot: UserChatSnapshot = {
      fullName: user.fullName,
      role: user.role,
      isKycVerified: Boolean(user.isKycVerified),
      properties,
      permits,
      acqNotifications,
    };

    const propSummary =
      properties.length > 0
        ? properties
            .map(
              (p) =>
                `Survey ${p.surveyNumber} (${p.district}, ULPIN=${
                  p.ulpin || 'Pending'
                }, LandUse=${p.landUseType}, Encumbrance=${
                  p.encumbranceStatus
                }, Verification=${p.applications[0]?.status || 'NONE'})`
            )
            .join('; ')
        : 'None';

    const permitSummary =
      permits.length > 0
        ? permits
            .map(
              (b) =>
                `${b.permitNumber} "${b.projectTitle}" (FSI ${b.proposedFsi}/${b.permissibleFsi}, Status=${b.status})`
            )
            .join('; ')
        : 'None';

    const acqSummary =
      acqNotifications.length > 0
        ? acqNotifications.map((n) => `${n.title}: ${n.message}`).join(' | ')
        : 'None';

    return {
      snapshot,
      promptText: `\nACTIVE USER CONTEXT:
- Logged in as: ${user.fullName} (Role: ${user.role}, DigiLocker KYC: ${
        user.isKycVerified ? 'Verified' : 'Unverified'
      })
- Live Parcels: ${propSummary}
- Live Bandhkam Permits: ${permitSummary}
- Acquisition Alerts: ${acqSummary}
Use these real records when answering the user's questions about their parcels, ULPINs, FSI, encumbrances, or building permissions.`,
    };
  } catch {
    return { promptText: '', snapshot: null };
  }
}

function getFallbackReply(
  message: string,
  language: ChatLanguage,
  snapshot: UserChatSnapshot | null
): string {
  const lower = message.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(message);
  const looksMarathi =
    language === 'mr' ||
    (language === 'auto' &&
      hasDevanagari &&
      /(आहे|नाही|कसे|करावे|लागतात|कोणती|उतारा|माझा|माझी|गुंठे|नकाशा|बांधकाम|परवानगी)/.test(
        message
      ));
  const looksHindi =
    language === 'hi' || (language === 'auto' && hasDevanagari && !looksMarathi);

  const asksAboutPersonalRecords =
    /(my |parcel|plot|ulpin|status|encumbrance|application|survey|खतौनी|उतारा|माझा|माझी|माझे|स्टेटस|भूखंड|प्लॉट)/.test(
      lower
    );
  const asksAboutBandhkam =
    /(bandhkam|fsi|dcr|building|permit|setback|plinth|occupancy|commencement|बांधकाम|परवानगी|भवन|नक्शा)/.test(
      lower
    );
  const asksAboutAcquisition =
    /(acqui|compen|rfctlarr|solatium|corridor|भूसंपादन|मुआवजा|अधिग्रहण)/.test(lower);
  const asksAboutRedBoundary =
    /(red|overlap|encroach|crimson|लाल|सीमा|ओव्हरलॅप)/.test(lower);
  const asksAboutConversion =
    /(guntha|acre|hectare|sq|convert|गुंठ|एकर|एकड़|क्षेत्रफळ)/.test(lower);

  if (looksMarathi) {
    const lines = ['**GeoTrust सहाय्यक**', ''];
    if (snapshot && asksAboutPersonalRecords) {
      lines.push(
        `नमस्कार **${snapshot.fullName}** (${snapshot.role}) — DigiLocker KYC: **${
          snapshot.isKycVerified ? 'सत्यापित ✓' : 'प्रलंबित'
        }**`
      );
      if (snapshot.properties.length > 0) {
        lines.push('**तुमचे नोंदणीकृत भूखंड (Live):**');
        snapshot.properties.slice(0, 4).forEach((p) => {
          lines.push(
            `- Survey **${p.surveyNumber}** (${p.district}) • ULPIN: \`${
              p.ulpin || 'Pending'
            }\` • बोजा: **${p.encumbranceStatus}** • स्थिती: **${
              p.applications[0]?.status || 'REGISTERED'
            }**`
          );
        });
      } else {
        lines.push('- सध्या कोणताही भूखंड नोंदवलेला नाही. *Add Property* मधून नवीन प्लॉट जोडा.');
      }
      if (snapshot.permits.length > 0) {
        lines.push('**बांधकाम परवानगी अर्ज:**');
        snapshot.permits.slice(0, 3).forEach((b) => {
          lines.push(
            `- **${b.permitNumber}** (${b.projectTitle}) • FSI ${b.proposedFsi}/${b.permissibleFsi} • स्थिती: **${b.status}**`
          );
        });
      }
      return lines.join('\n');
    }

    if (asksAboutBandhkam) {
      return [
        '**बांधकाम परवानगी (UDCPR Bandhkam Parwanagi)**',
        '- **पात्रता:** मंजूर भूखंड, **CLEAR** बोजा स्थिती (Bank Mortgage / Court Stay / Govt Freeze नसलेला) आणि NA जमीन प्रकार आवश्यक.',
        '- **FSI व सेटबॅक प्री-चेक:** प्लॉट क्षेत्रफळ व रस्त्याच्या रुंदीनुसार परवानगीयोग्य FSI (1.1 ते 2.0+) तपासून अर्ज सबमिट करा.',
        '- **टप्पे:** *SUBMITTED* -> *OFFICER_RECOMMENDED* -> *Commencement Certificate (CC)* -> *Plinth Inspection* -> *QR Occupancy Certificate (OC)*.',
      ].join('\n');
    }

    if (asksAboutRedBoundary) {
      return [
        '**सीमा लाल (Crimson Red) का दिसते?**',
        '- तुमचा कोपरा किंवा प्लॉट सीमा आधीपासून नोंदवलेल्या भूखंडाच्या आत किंवा **1 मीटरच्या आत** आल्यास Turf.js तपासणी सीमा लाल दाखवते.',
        '- लाल कोपऱ्याचे मार्कर ड्रॅग करून मोकळ्या जागेवर नेल्यास नोंदणी सुरू करता येते.',
      ].join('\n');
    }

    return [
      '**GeoTrust सहाय्यक — झटपट मार्गदर्शन**',
      '- **नवीन प्लॉट नोंदणी:** *Add Property* पेजवर Survey No., क्षेत्रफळ व पत्ता भरा आणि सॅटेलाइट नकाशावर किमान 3 कोपरे मार्क करा.',
      '- **आवश्यक कागदपत्रे:** **7/12 उतारा**, **प्रॉपर्टी कार्ड / नकाशा**, **खरेदीखत (Sale Deed)** व ओळखपत्र.',
      '- **क्षेत्रफळ रूपांतरण:** **1 एकर = 40 गुंठे** आणि **1 गुंठा = 1,011.71 चौ.मी.**',
      '- **बांधकाम परवानगी:** *Building Permissions* मधून CC, Plinth Check आणि QR OC मिळवा.',
    ].join('\n');
  }

  if (looksHindi) {
    const lines = ['**GeoTrust सहायक**', ''];
    if (snapshot && asksAboutPersonalRecords) {
      lines.push(
        `नमस्ते **${snapshot.fullName}** (${snapshot.role}) — DigiLocker KYC: **${
          snapshot.isKycVerified ? 'सत्यापित ✓' : 'लंबित'
        }**`
      );
      if (snapshot.properties.length > 0) {
        lines.push('**आपके पंजीकृत भूखंड (Live):**');
        snapshot.properties.slice(0, 4).forEach((p) => {
          lines.push(
            `- Survey **${p.surveyNumber}** (${p.district}) • ULPIN: \`${
              p.ulpin || 'Pending'
            }\` • भार (Encumbrance): **${p.encumbranceStatus}** • स्थिति: **${
              p.applications[0]?.status || 'REGISTERED'
            }**`
          );
        });
      } else {
        lines.push('- अभी कोई भूखंड पंजीकृत नहीं है। *Add Property* से नया प्लॉट दर्ज करें।');
      }
      if (snapshot.permits.length > 0) {
        lines.push('**भवन निर्माण अनुमति (Bandhkam) आवेदन:**');
        snapshot.permits.slice(0, 3).forEach((b) => {
          lines.push(
            `- **${b.permitNumber}** (${b.projectTitle}) • FSI ${b.proposedFsi}/${b.permissibleFsi} • स्थिति: **${b.status}**`
          );
        });
      }
      return lines.join('\n');
    }

    if (asksAboutBandhkam) {
      return [
        '**भवन निर्माण अनुमति (UDCPR Bandhkam Parwanagi)**',
        '- **पात्रता:** सत्यापित भूखंड, **CLEAR** भार स्थिति (कोई बैंक मॉर्टगेज या कोर्ट स्टे नहीं) और NA भूमि उपयोग आवश्यक है।',
        '- **FSI और सेटबैक प्री-चेक:** सड़क की चौड़ाई और प्लॉट क्षेत्र के आधार पर अनुमेय FSI की जांच करके आवेदन जमा करें।',
        '- **चरण:** *SUBMITTED* -> *OFFICER_RECOMMENDED* -> *Commencement Certificate (CC)* -> *Plinth Check* -> *QR Occupancy Certificate (OC)*।',
      ].join('\n');
    }

    if (asksAboutRedBoundary) {
      return [
        '**सीमा लाल (Crimson Red) क्यों होती है?**',
        '- यदि आपका कोई कोना या सीमा पहले से पंजीकृत ज़मीन के अंदर या **1 मीटर** के भीतर आती है, तो वह लाल हो जाती है और डुप्लीकेट पंजीकरण रोक दिया जाता है।',
        '- लाल हैंडल को खाली क्षेत्र में ड्रैग करके इसे ठीक करें।',
      ].join('\n');
    }

    return [
      '**GeoTrust सहायक — त्वरित मार्गदर्शन**',
      '- **नया प्लॉट पंजीकरण:** *Add Property* पर Survey No., क्षेत्रफल और पता भरें तथा सैटेलाइट मैप पर कम से कम 3 कोने चुनें।',
      '- **आवश्यक दस्तावेज़:** **7/12 खतौनी/उतारा**, **प्रॉपर्टी कार्ड / सर्वे मैप**, **सेल डीड** और पहचान पत्र।',
      '- **क्षेत्रफल रूपांतरण:** **1 एकड़ = 40 गुंठा** और **1 गुंठा = 1,011.71 वर्ग मीटर**।',
      '- **बांधकाम परवानगी:** *Building Permissions* से FSI प्री-चेक, CC और QR OC प्राप्त करें।',
    ].join('\n');
  }

  if (snapshot && asksAboutPersonalRecords) {
    const lines = [
      `**GeoTrust Account Summary — ${snapshot.fullName}** (${snapshot.role})`,
      `- **DigiLocker e-KYC:** ${
        snapshot.isKycVerified
          ? 'Verified ✓'
          : 'Not yet verified (complete under Profile & DigiLocker)'
      }`,
    ];
    if (snapshot.properties.length > 0) {
      lines.push('- **Registered Parcels:**');
      snapshot.properties.slice(0, 4).forEach((p) => {
        lines.push(
          `  - Survey **${p.surveyNumber}** (${p.district}) • ULPIN: \`${
            p.ulpin || 'Pending Officer Approval'
          }\` • Encumbrance: **${p.encumbranceStatus}** • Verification: **${
            p.applications[0]?.status || 'REGISTERED'
          }**`
        );
      });
    } else {
      lines.push(
        '- **Parcels:** No parcels registered yet. Use **+ Add Property** to draw your boundary and submit.'
      );
    }
    if (snapshot.permits.length > 0) {
      lines.push('- **Bandhkam Building Permits:**');
      snapshot.permits.slice(0, 3).forEach((b) => {
        lines.push(
          `  - **${b.permitNumber}** — ${b.projectTitle} (FSI ${b.proposedFsi}/${b.permissibleFsi}, Status: **${b.status}**)`
        );
      });
    }
    return lines.join('\n');
  }

  if (asksAboutBandhkam) {
    return [
      '**UDCPR Bandhkam Parwanagi (Building Permission) Guide**',
      '- **Pre-requisites:** Parcel must have an **APPROVED** verification status, **CLEAR** encumbrance (no Bank Mortgage / Court Stay / Govt Freeze), and compliant NA land-use.',
      '- **Automated DCR Pre-Check:** Run the instant FSI, ground coverage, setback, and development fee check on *Building Permissions* before submitting.',
      '- **Stages:** `SUBMITTED` -> Officer Technical Scrutiny (`OFFICER_RECOMMENDED`) -> Admin issues **Commencement Certificate (CC)** -> Officer certifies **Plinth Verification** -> Final **QR Occupancy Certificate (OC)**.',
    ].join('\n');
  }

  if (asksAboutAcquisition) {
    return [
      '**RFCTLARR 2013 Government Land Acquisition Workflow**',
      '- **Creation & Verification:** Admins map acquisition corridors/polygons (`PROPOSED`), Verification Officers perform field audits (`OFFICER_VERIFIED` / `DISCREPANCY_FLAGGED`), and Admins publish final awards (`AWARD_PUBLISHED`).',
      '- **Compensation Formula:** Affected sq.m × Rate/sq.m × Rural/Urban Multiplier + **100% Statutory Solatium**.',
      '- **Citizen View:** Citizens strictly see only their own impacted parcels and can file acceptance or dispute claims under *Govt Acquisitions*.',
    ].join('\n');
  }

  if (asksAboutRedBoundary) {
    return [
      '**Why Boundaries Turn Crimson Red**',
      '- GeoTrust validates placed or dragged polygon corners server-side and client-side with Turf.js spatial checks (point-in-polygon, 1m proximity, and polygon overlap).',
      '- If your corner lands inside or within **1 meter** of an existing claim, your polygon highlights in **crimson red** and submission is blocked until you adjust the handles clear of the overlap.',
    ].join('\n');
  }

  if (asksAboutConversion) {
    return [
      '**WGS84 Land Area Conversions**',
      '- **1 Acre** = **40 Guntha** = **4,046.86 sq.m** = **43,560 sq.ft**',
      '- **1 Guntha** = **1,011.71 sq.m** = **1,089 sq.ft**',
      '- **1 Hectare** = **10,000 sq.m** ≈ **2.471 Acres** ≈ **98.84 Guntha**',
      '- GeoTrust automatically computes exact geodesic polygon area as you place or drag corners on the map.',
    ].join('\n');
  }

  return [
    '**GeoTrust Assistant — Quick Guide**',
    '- **Parcel Registration:** Open *+ Add Property*, enter Survey No., Type & Address, mark at least **3 corners** on the Esri Satellite Map, and attach your **7/12 Extract** or **Sale Deed**.',
    '- **Bandhkam Parwanagi:** Use *Building Permissions* for automated UDCPR FSI/setback checks, Commencement Certificates (CC), Plinth checks, and QR Occupancy Certificates (OC).',
    '- **Area Units:** **1 Acre = 40 Guntha** (**1 Guntha = 1,011.71 sq.m**).',
    '- **Audit & Verification:** Every verification, encumbrance lock, and sanction is sealed into our **SHA-256 Blockchain Ledger** and verified parcels receive a 14-digit **Bhu-Aadhaar ULPIN**.',
  ].join('\n');
}

export const chatWithAssistant = async (req: Request, res: Response) => {
  try {
    const { message, language, history } = req.body as {
      message?: unknown;
      language?: unknown;
      history?: unknown;
    };

    if (typeof message !== 'string' || message.trim().length === 0) {
      return sendError(res, 'Message is required', 400);
    }

    const trimmedMessage = message.trim().slice(0, 2000);
    const selectedLanguage = normalizeLanguage(language);
    const { promptText: userContext, snapshot } = await resolveOptionalUserContext(req);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return res.json({
        success: true,
        reply: getFallbackReply(trimmedMessage, selectedLanguage, snapshot),
        fallback: true,
      });
    }

    const sanitizedHistory: ChatHistoryItem[] = Array.isArray(history)
      ? history
          .filter(
            (item): item is ChatHistoryItem =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as ChatHistoryItem).role === 'user' ||
                (item as ChatHistoryItem).role === 'model') &&
              typeof (item as ChatHistoryItem).text === 'string' &&
              (item as ChatHistoryItem).text.trim().length > 0
          )
          .slice(-12)
          .map((item) => ({
            role: item.role,
            text: item.text.trim().slice(0, 2000),
          }))
      : [];

    const systemInstruction = `${GEOTRUST_SYSTEM_INSTRUCTION}\n\n${buildLanguageDirective(
      selectedLanguage
    )}${userContext}`;

    const contents = [
      ...sanitizedHistory.map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: 'user' as const,
        parts: [{ text: trimmedMessage }],
      },
    ];

    const ai = new GoogleGenAI({ apiKey });
    const candidateModels = [
      ...(process.env.GEMINI_MODEL?.trim() ? [process.env.GEMINI_MODEL.trim()] : []),
      'gemini-2.5-flash',
      'gemini-2.0-flash',
    ];

    let replyText = '';
    let lastError: unknown = null;

    for (const modelName of Array.from(new Set(candidateModels))) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            temperature: 0.4,
            maxOutputTokens: 800,
          },
        });

        replyText = (typeof response.text === 'string' ? response.text : '')?.trim() || '';
        if (replyText) break;
      } catch (modelErr: any) {
        lastError = modelErr;
        const msg = String(modelErr?.message || '').toLowerCase();
        const status = modelErr?.status;
        if (status === 404 || msg.includes('not found') || msg.includes('not supported')) {
          continue;
        }
        break;
      }
    }

    if (!replyText) {
      if (lastError) {
        console.warn('Assistant fallback responder activated:', lastError);
      }
      return res.json({
        success: true,
        reply: getFallbackReply(trimmedMessage, selectedLanguage, snapshot),
        fallback: true,
      });
    }

    return res.json({
      success: true,
      reply: replyText,
      fallback: false,
    });
  } catch (err) {
    console.error('chatWithAssistant error:', err);
    const lang = normalizeLanguage(req.body?.language);
    const msg = typeof req.body?.message === 'string' ? req.body.message : '';
    const { snapshot } = await resolveOptionalUserContext(req).catch(() => ({
      promptText: '',
      snapshot: null,
    }));
    return res.json({
      success: true,
      reply: getFallbackReply(msg, lang, snapshot),
      fallback: true,
    });
  }
};
