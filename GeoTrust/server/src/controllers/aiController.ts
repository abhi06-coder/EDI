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

const GEOTRUST_SYSTEM_INSTRUCTION = `You are GeoTrust AI, the official multilingual land governance, Bandhkam Parwanagi (Building Permission), and GIS assistant for GeoTrust.

PLATFORM OVERVIEW & ROLES:
- GeoTrust digitizes land parcel registration (with 14-digit Bhu-Aadhaar ULPIN), satellite boundary mapping, Bandhkam Parwanagi (UDCPR Building Permission: Commencement Certificate -> Plinth Check -> Occupancy Certificate), Government Land Acquisition (RFCTLARR 2013), Encumbrance Locks (Bank Mortgage / Court Stay / Govt Freeze), and Public Title Verification.
- Three user roles exist:
  1. Citizen (USER): Registers land parcels, draws satellite boundaries, uploads 7/12 & deeds, applies for Bandhkam Parwanagi with AI FSI/DCR Pre-Check, views Govt Acquisition compensation, and searches Public ULPIN Title Registry.
  2. Verification Officer (VERIFICATION_OFFICER): Inspects land parcels, runs technical Bandhkam scrutiny (AI Trust Score + DCR checklist), certifies Plinth/OC inspections, verifies Govt Acquisitions, and places/clears Encumbrance locks.
  3. Admin (ADMIN): Oversees users & roles, creates/publishes Govt Acquisitions, and issues final Building Sanctions (Commencement Certificate / Occupancy Certificate).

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

async function resolveOptionalUserContext(req: Request): Promise<string> {
  try {
    const authHeader = req.headers.authorization;
    const secret = process.env.JWT_SECRET;
    if (!authHeader || !authHeader.startsWith('Bearer ') || !secret) {
      return '';
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, secret) as { userId?: string };
    if (!decoded?.userId) return '';

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        fullName: true,
        role: true,
        isKycVerified: true,
      },
    });
    if (!user) return '';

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

    return `\nACTIVE USER CONTEXT:
- Logged in as: ${user.fullName} (Role: ${user.role}, DigiLocker KYC: ${
      user.isKycVerified ? 'Verified' : 'Unverified'
    })
- Live Parcels: ${propSummary}
- Live Bandhkam Permits: ${permitSummary}
- Acquisition Alerts: ${acqSummary}
Use these real records when answering the user's questions about their parcels, ULPINs, FSI, encumbrances, or building permissions.`;
  } catch {
    return '';
  }
}

function getFallbackReply(message: string, language: ChatLanguage): string {
  const lower = message.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(message);
  const looksMarathi =
    language === 'mr' ||
    (language === 'auto' &&
      hasDevanagari &&
      /(आहे|नाही|कसे|करावे|लागतात|कोणती|उतारा|माझा|माझी|गुंठे|नकाशा)/.test(message));
  const looksHindi =
    language === 'hi' || (language === 'auto' && hasDevanagari && !looksMarathi);

  if (looksMarathi) {
    return [
      '**GeoTrust AI सहाय्यक (ऑफलाइन मार्गदर्शन मोड)**',
      '',
      'सध्या AI सेवेची मर्यादा किंवा कनेक्शन अडचण असल्यामुळे खालील मुख्य माहिती देत आहे:',
      '- **नवीन प्लॉट नोंदणी:** *Add Property* पेजवर Survey No., क्षेत्रफळ व पत्ता भरा आणि सॅटेलाइट नकाशावर किमान 3 कोपरे मार्क करा.',
      '- **लाल सीमा (Red Boundary):** तुमचा कोपरा किंवा सीमा आधीच नोंदवलेल्या भूखंडाच्या आत किंवा 1 मीटरच्या आत आल्यास सीमा लाल होते आणि ड्युप्लिकेट नोंदणी थांबवली जाते.',
      '- **आवश्यक कागदपत्रे:** 7/12 उतारा, प्रॉपर्टी कार्ड / नकाशा, खरेदीखत (Sale Deed) आणि ओळखपत्र.',
      '- **एकर व गुंठा रूपांतरण:** **1 एकर = 40 गुंठे** आणि **1 गुंठा = 1,011.71 चौ.मी.**',
    ].join('\n');
  }

  if (looksHindi) {
    return [
      '**GeoTrust AI सहायक (ऑफ़लाइन मार्गदर्शन मोड)**',
      '',
      'अभी AI सेवा की सीमा या कनेक्शन के कारण यह त्वरित मार्गदर्शन उपलब्ध है:',
      '- **नया प्लॉट पंजीकरण:** *Add Property* पेज पर Survey No., क्षेत्रफल और पता भरें, तथा सैटेलाइट मैप पर कम से कम 3 कोने चुनें।',
      '- **लाल सीमा (Red Boundary):** यदि आपका कोई कोना या सीमा पहले से पंजीकृत ज़मीन के अंदर या 1 मीटर के दायरे में आती है, तो वह लाल हो जाती है और डुप्लीकेट पंजीकरण रोक दिया जाता है।',
      '- **आवश्यक दस्तावेज़:** 7/12 खतौनी/उतारा, प्रॉपर्टी कार्ड / सर्वे मैप, सेल डीड और पहचान पत्र।',
      '- **एकड़ से गुंठा रूपांतरण:** **1 एकड़ = 40 गुंठा** और **1 गुंठा = 1,011.71 वर्ग मीटर**।',
    ].join('\n');
  }

  if (lower.includes('red') || lower.includes('overlap') || lower.includes('encroach')) {
    return [
      '**Why Boundaries Turn Crimson Red**',
      '- Existing registered plots appear in **amber** on the satellite map.',
      '- GeoTrust checks every placed or dragged corner with Turf.js (`booleanPointInPolygon` + 1m proximity and polygon overlap checks).',
      '- If a corner lands inside/within 1m of an existing parcel or polygons intersect, your boundary turns **red** and registration is blocked until you drag the red handle(s) clear.',
    ].join('\n');
  }

  return [
    '**GeoTrust AI Assistant (Quick Reference Mode)**',
    '',
    'The live AI service is temporarily unavailable or unconfigured, so here is a quick summary:',
    '- **Parcel Registration:** Open *Add Property*, enter Survey No., Type & Address, then mark at least **3 corners** on the Esri Satellite Map (drag handles freely or use Fullscreen).',
    '- **Area Units:** GeoTrust auto-converts WGS84 area (**1 Acre = 40 Guntha**, **1 Guntha = 1,011.71 sq.m**).',
    '- **Documents:** Upload your **7/12 Extract (Satbara)**, **Ownership / Sale Deed**, **Tax Receipt**, or **Survey Map** when submitting a verification application.',
    '- **Deletion Requests:** Citizens submit a deletion reason on *Properties*; a Verification Officer reviews and approves/rejects it.',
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
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return res.json({
        success: true,
        reply: getFallbackReply(trimmedMessage, selectedLanguage),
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

    const userContext = await resolveOptionalUserContext(req);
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
      process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
      'gemini-2.5-flash',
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

        replyText = response.text?.trim() || '';
        if (replyText) break;
      } catch (modelErr: any) {
        lastError = modelErr;
        const msg = String(modelErr?.message || '').toLowerCase();
        const status = modelErr?.status;
        // Retry with fallback model only if the primary model ID is not found/unsupported
        if (status === 404 || msg.includes('not found') || msg.includes('not supported')) {
          continue;
        }
        break;
      }
    }

    if (!replyText) {
      if (lastError) {
        console.warn('Gemini generateContent fallback activated:', lastError);
      }
      return res.json({
        success: true,
        reply: getFallbackReply(trimmedMessage, selectedLanguage),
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
    return res.json({
      success: true,
      reply: getFallbackReply(msg, lang),
      fallback: true,
    });
  }
};
