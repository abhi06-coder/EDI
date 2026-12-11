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
  if (typeof lang !== 'string') return 'auto';
  const normalized = lang.trim().toLowerCase();
  if (normalized === 'en' || normalized === 'english') return 'en';
  if (normalized === 'mr' || normalized === 'marathi' || normalized === 'मराठी') return 'mr';
  if (normalized === 'hi' || normalized === 'hindi' || normalized === 'हिंदी') return 'hi';
  return 'auto';
}

function buildLanguageDirective(language: ChatLanguage): string {
  switch (language) {
    case 'mr':
      return 'STRICT OUTPUT LANGUAGE (मराठी): Reply entirely in clear, natural Marathi (मराठी, Devanagari script). Keep technical terms like Survey No., ULPIN, Acre, Guntha, 7/12, FSI, and Satellite Map easy to understand.';
    case 'hi':
      return 'STRICT OUTPUT LANGUAGE (हिंदी): Reply entirely in clear, natural Hindi (हिंदी, Devanagari script). Keep technical terms like Survey No., ULPIN, Acre, Guntha, 7/12, FSI, and Satellite Map easy to understand.';
    case 'en':
      return 'STRICT OUTPUT LANGUAGE (English): Reply entirely in clear, concise English.';
    case 'auto':
    default:
      return 'LANGUAGE RULE (Auto): Automatically detect the language of the user\'s latest message (English, Marathi / मराठी, or Hindi / हिंदी) and reply strictly in that same language.';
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

  // 1. Check instructional "how-to" & domain intents BEFORE the Account Summary check
  const asksAboutRedBoundary =
    /(red|overlap|encroach|crimson|लाल|ओव्हरलॅप|अतिक्रमण)/.test(lower);
  const asksAboutBoundaryMarking =
    /(mark|draw|corner|satellite map|boundary|कोपर|नकाशा|सीमा|मार्क|ड्रॉ|सैटेलाइट|नक्शा|कॉर्नर)/.test(
      lower
    );
  const asksAboutDocuments =
    /(7\/12|satbara|document|deed|index-ii|tax receipt|utara|खतौनी|उतारा|कागदपत्र|दस्तावेज़|खरेदीखत)/.test(
      lower
    );
  const asksAboutAcquisition =
    /(acquisition|aquisition|corridor|rfctlarr|compensation|freeze|solatium|भूसंपादन|मुआवजा|अधिग्रहण|फ्रीज)/.test(
      lower
    );
  const asksAboutBandhkam =
    /(bandhkam|fsi|dcr|building|permit|setback|plinth|occupancy|commencement|बांधकाम|परवानगी|भवन|नक्शा)/.test(
      lower
    );
  const asksAboutConversion =
    /(guntha|acre|hectare|sq\.?\s?m|sq\.?\s?ft|convert|गुंठ|एकर|एकड़|क्षेत्रफळ)/.test(lower);

  // 2. Only return Account Summary when the user explicitly asks for personal account/records
  const asksAboutAccountSummary =
    /(my account|my parcels?|my status|my permits?|माझे भूखंड|माझी खाती|माझा स्टेटस|माझ्या परवानग्या|मेरा खाता|मेरे भूखंड|मेरा स्टेटस|मेरी अनुमति|मेरा अकाउंट)/.test(
      lower
    );

  if (looksMarathi) {
    if (asksAboutRedBoundary) {
      return [
        '**सीमा लाल (Crimson Red) का दिसते?**',
        '- तुमचा कोपरा किंवा प्लॉट सीमा आधीपासून नोंदवलेल्या भूखंडाच्या आत किंवा **1 मीटरच्या आत** आल्यास Turf.js तपासणी सीमा लाल दाखवते.',
        '- लाल कोपऱ्याचे मार्कर ड्रॅग करून मोकळ्या जागेवर नेल्यास नोंदणी सुरू करता येते.',
      ].join('\n');
    }

    if (asksAboutBoundaryMarking) {
      return [
        '**सॅटेलाइट नकाशावर प्लॉट सीमा कशी मार्क करावी (Boundary Marking Guide)**',
        '- **पायरी १:** *+ Add Property* उघडून Survey No., क्षेत्रफळ आणि गाव/जिल्हा निवडा.',
        '- **पायरी २:** नकाशावरील **Quick Jump** किंवा सर्च बार वापरून तुमच्या गावावर झूम करा आणि **Satellite / Street** लेयर वापरा.',
        '- **पायरी ३:** प्लॉटच्या किमान **3 कोपऱ्यांवर** क्लिक करा — तुम्ही कोपऱ्यांचे मार्कर ड्रॅग करू शकता, **Undo Last Point** वापरू शकता किंवा अचूकतेसाठी **Fullscreen** उघडू शकता.',
        '- **पायरी ४:** प्रणाली **WGS84** प्रमाणे Sq.m, Guntha व Acres मोजते आणि कोणताही ओव्हरलॅप नसल्याची खात्री करते.',
      ].join('\n');
    }

    if (asksAboutDocuments) {
      return [
        '**जमीन पडताळणीसाठी आवश्यक कागदपत्रे (7/12 व इतर)**',
        '- **7/12 उतारा (Satbara):** अद्ययावत मालकी व क्षेत्रफळ नोंद असलेला पीडीएफ/स्कॅन.',
        '- **खरेदीखत / Index-II (Sale Deed):** नोंदणीकृत मालकी हक्काचा पुरावा.',
        '- **प्रॉपर्टी कार्ड / मोजणी नकाशा (Survey Map):** मोजणी सीमा व चतुःसीमा दर्शविणारा नकाशा.',
        '- **कर पावती व ओळखपत्र:** अद्ययावत मालमत्ता कर पावती आणि DigiLocker e-KYC.',
      ].join('\n');
    }

    if (asksAboutAcquisition) {
      return [
        '**शासकीय भूसंपादन (RFCTLARR 2013) व टायटल फ्रीझ प्रणाली**',
        '- **कॉरिडॉर आणि पूर्ण प्लॉट मॅपिंग:** Admin प्रकल्पाचा रस्ता/कॅनॉल कॉरिडॉर किंवा **100% Full Plot** भूसंपादन झोन मॅप करतात (`PROPOSED`), Verification Officer क्षेत्र तपासणी करतात (`OFFICER_VERIFIED`), आणि नंतर अंतिम अवॉर्ड (`AWARD_PUBLISHED`) प्रसिद्ध होतो.',
        '- **स्वयंचलित टायटल फ्रीझ (Freeze Lock):** भूसंपादन झोनला स्पर्श करणाऱ्या प्लॉट्सवर आपोआप `GOVT_ACQUISITION_FREEZE` लॉक लागतो, ज्यामुळे त्या दरम्यान बांधकाम परवानगी किंवा चुकीचे व्यवहार थांबवले जातात.',
        '- **RFCTLARR 2013 भरपाई सूत्र:** `बाधित चौ.मी. × दर (₹/चौ.मी.) × गुणक (Multiplier) + 100% सांत्वन रक्कम (Solatium)`.',
      ].join('\n');
    }

    if (asksAboutBandhkam) {
      return [
        '**बांधकाम परवानगी (UDCPR Bandhkam Parwanagi)**',
        '- **पात्रता:** मंजूर भूखंड, **CLEAR** बोजा स्थिती (Bank Mortgage / Court Stay / Govt Freeze नसलेला) आणि NA जमीन प्रकार आवश्यक.',
        '- **FSI व सेटबॅक प्री-चेक:** प्लॉट क्षेत्रफळ व रस्त्याच्या रुंदीनुसार परवानगीयोग्य FSI (1.1 ते 2.0+) तपासून अर्ज सबमिट करा.',
        '- **टप्पे:** *SUBMITTED* -> *OFFICER_RECOMMENDED* -> *Commencement Certificate (CC)* -> *Plinth Inspection* -> *QR Occupancy Certificate (OC)*.',
      ].join('\n');
    }

    if (asksAboutConversion) {
      return [
        '**जमीन क्षेत्रफळ रूपांतरण (WGS84)**',
        '- **1 एकर** = **40 गुंठे** = **4,046.86 चौ.मी.**',
        '- **1 गुंठा** = **1,011.71 चौ.मी.** = **1,089 चौ.फूट**',
        '- **1 हेक्टर** = **10,000 चौ.मी.** ≈ **2.471 एकर**',
      ].join('\n');
    }

    if (snapshot && asksAboutAccountSummary) {
      const lines = ['**GeoTrust सहाय्यक**', ''];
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

    return [
      '**GeoTrust सहाय्यक — झटपट मार्गदर्शन**',
      '- **नवीन प्लॉट नोंदणी:** *Add Property* पेजवर Survey No., क्षेत्रफळ व पत्ता भरा आणि सॅटेलाइट नकाशावर किमान 3 कोपरे मार्क करा.',
      '- **आवश्यक कागदपत्रे:** **7/12 उतारा**, **प्रॉपर्टी कार्ड / नकाशा**, **खरेदीखत (Sale Deed)** व ओळखपत्र.',
      '- **क्षेत्रफळ रूपांतरण:** **1 एकर = 40 गुंठे** आणि **1 गुंठा = 1,011.71 चौ.मी.**',
      '- **बांधकाम परवानगी:** *Building Permissions* मधून CC, Plinth Check आणि QR OC मिळवा.',
    ].join('\n');
  }

  if (looksHindi) {
    if (asksAboutRedBoundary) {
      return [
        '**सीमा लाल (Crimson Red) क्यों होती है?**',
        '- यदि आपका कोई कोना या सीमा पहले से पंजीकृत ज़मीन के अंदर या **1 मीटर** के भीतर आती है, तो वह लाल हो जाती है और डुप्लीकेट पंजीकरण रोक दिया जाता है।',
        '- लाल हैंडल को खाली क्षेत्र में ड्रैग करके इसे ठीक करें।',
      ].join('\n');
    }

    if (asksAboutBoundaryMarking) {
      return [
        '**सैटेलाइट मैप पर प्लॉट सीमा कैसे मार्क करें (Satellite Boundary Marking Guide)**',
        '- **चरण 1:** *+ Add Property* खोलें और Survey No., क्षेत्रफल और पता भरें।',
        '- **चरण 2:** मैप के **Quick Jump** या सर्च बार से अपने शहर/गांव पर ज़ूम करें और **Satellite / Street** लेयर चुनें।',
        '- **चरण 3:** प्लॉट के कम से कम **3 कोनों** पर क्लिक करें — आप कोने ड्रैग कर सकते हैं, **Undo Last Point** से पिछला बिंदु हटा सकते हैं, या **Fullscreen** मोड का उपयोग कर सकते हैं।',
        '- **चरण 4:** सिस्टम **WGS84** से सटीक क्षेत्रफल निकालता है और ओवरलैप जांच करता है।',
      ].join('\n');
    }

    if (asksAboutDocuments) {
      return [
        '**भूमि सत्यापन के लिए आवश्यक दस्तावेज़ (7/12 व अन्य)**',
        '- **7/12 उतारा / खतौनी:** नवीनतम स्वामित्व और क्षेत्रफल विवरण वाला दस्तावेज़।',
        '- **रजिस्टर्ड सेल डीड (Sale Deed / Index-II):** कानूनी स्वामित्व प्रमाण।',
        '- **प्रॉपर्टी कार्ड / सर्वे मैप:** भूखंड की सीमा व चतुःसीमा दर्शाने वाला नक्शा।',
        '- **कर रसीद व पहचान पत्र:** अद्यतन संपत्ति कर रसीद और DigiLocker e-KYC।',
      ].join('\n');
    }

    if (asksAboutAcquisition) {
      return [
        '**सरकारी भूमि अधिग्रहण (RFCTLARR 2013) एवं टाइटल फ्रीज़**',
        '- **कॉरिडोर व पूर्ण-प्लॉट मैपिंग:** Admin सड़क/कॉरिडोर या **100% Full Plot** अधिग्रहण क्षेत्र चिह्नित करते हैं (`PROPOSED`), अधिकारी सत्यापन करते हैं (`OFFICER_VERIFIED`), और अंतिम अवॉर्ड (`AWARD_PUBLISHED`) जारी होता है।',
        '- **स्वचालित टाइटल फ्रीज़ लॉक:** प्रभावित भूखंडों पर स्वतः `GOVT_ACQUISITION_FREEZE` लॉक लग जाता है ताकि निर्माण अनुमति या गलत हस्तांतरण रोका जा सके।',
        '- **RFCTLARR 2013 मुआवजा:** `प्रभावित वर्ग मी. × दर (₹/वर्ग मी.) × गुणक + 100% सांत्वना राशि (Solatium)`।',
      ].join('\n');
    }

    if (asksAboutBandhkam) {
      return [
        '**भवन निर्माण अनुमति (UDCPR Bandhkam Parwanagi)**',
        '- **पात्रता:** सत्यापित भूखंड, **CLEAR** भार स्थिति (कोई बैंक मॉर्टगेज या कोर्ट स्टे नहीं) और NA भूमि उपयोग आवश्यक है।',
        '- **FSI और सेटबैक प्री-चेक:** सड़क की चौड़ाई और प्लॉट क्षेत्र के आधार पर अनुमेय FSI की जांच करके आवेदन जमा करें।',
        '- **चरण:** *SUBMITTED* -> *OFFICER_RECOMMENDED* -> *Commencement Certificate (CC)* -> *Plinth Check* -> *QR Occupancy Certificate (OC)*।',
      ].join('\n');
    }

    if (asksAboutConversion) {
      return [
        '**भूमि क्षेत्रफल रूपांतरण (WGS84)**',
        '- **1 एकड़** = **40 गुंठा** = **4,046.86 वर्ग मीटर**',
        '- **1 गुंठा** = **1,011.71 वर्ग मीटर** = **1,089 वर्ग फुट**',
        '- **1 हेक्टेयर** = **10,000 वर्ग मीटर** ≈ **2.471 एकड़**',
      ].join('\n');
    }

    if (snapshot && asksAboutAccountSummary) {
      const lines = ['**GeoTrust सहायक**', ''];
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

    return [
      '**GeoTrust सहायक — त्वरित मार्गदर्शन**',
      '- **नया प्लॉट पंजीकरण:** *Add Property* पर Survey No., क्षेत्रफल और पता भरें तथा सैटेलाइट मैप पर कम से कम 3 कोने चुनें।',
      '- **आवश्यक दस्तावेज़:** **7/12 खतौनी/उतारा**, **प्रॉपर्टी कार्ड / सर्वे मैप**, **सेल डीड** और पहचान पत्र।',
      '- **क्षेत्रफल रूपांतरण:** **1 एकड़ = 40 गुंठा** और **1 गुंठा = 1,011.71 वर्ग मीटर**।',
      '- **बांधकाम परवानगी:** *Building Permissions* से FSI प्री-चेक, CC और QR OC प्राप्त करें।',
    ].join('\n');
  }

  if (asksAboutRedBoundary) {
    return [
      '**Why Boundaries Turn Crimson Red**',
      '- GeoTrust validates placed or dragged polygon corners server-side and client-side with Turf.js spatial checks (point-in-polygon, 1m proximity, and polygon overlap).',
      '- If your corner lands inside or within **1 meter** of an existing claim, your polygon highlights in **crimson red** and submission is blocked until you adjust the handles clear of the overlap.',
    ].join('\n');
  }

  if (asksAboutBoundaryMarking) {
    return [
      '**Satellite Boundary Marking Guide**',
      '- **Step 1:** Open *+ Add Property* and enter your Survey Number, Property Type, Area, and Village/District.',
      '- **Step 2:** Use the map search bar or **Quick Jump** city buttons to zoom to your parcel, and toggle between **Satellite** (Esri high-res imagery) and **Street** views.',
      '- **Step 3:** Click at least **3 corners** around your plot boundary. Drag any corner marker to refine alignment with fences/bunds, use **Undo Last Point** or **Clear Points** if needed, or click **Fullscreen** for precision.',
      '- **Step 4:** GeoTrust computes exact **WGS84** Sq.m, Guntha, and Acre area automatically and checks for overlaps against neighboring plots before submission.',
    ].join('\n');
  }

  if (asksAboutDocuments) {
    return [
      '**Required Land Verification Documents (7/12 & Title Proof)**',
      '- **7/12 Extract (Satbara / Property Record):** Current revenue extract matching your Survey Number and area.',
      '- **Registered Sale Deed / Ownership Proof (Index-II):** Legal conveyance deed proving ownership.',
      '- **Property Card / Survey Map:** Official boundary sketch or village map showing parcel dimensions.',
      '- **Tax Receipt & KYC:** Latest municipal/gram panchayat tax receipt and **DigiLocker e-KYC** verification.',
      '- *Tip:* You can add a **Custom Label & Note** on every uploaded PDF/image (verified by SHA-256 tamper protection).',
    ].join('\n');
  }

  if (asksAboutAcquisition) {
    return [
      '**Government Land Acquisition & RFCTLARR 2013 Workflow**',
      '- **Corridor & Full-Plot Mapping:** Admins define linear project corridors/polygons or select a **100% Full Plot** acquisition zone (`PROPOSED`). Verification Officers audit boundaries (`OFFICER_VERIFIED`), and Admins publish final awards (`AWARD_PUBLISHED`).',
      '- **Automatic Title Freeze Locks:** Intersecting parcels automatically receive a `GOVT_ACQUISITION_FREEZE` encumbrance lock, blocking conflicting Bandhkam building permits until resolved.',
      '- **RFCTLARR 2013 Compensation:** `Affected sq.m × Rate/sq.m × Rural/Urban Multiplier + 100% Statutory Solatium`. Affected owners can file payout KYC details or measurement objections under *Govt Acquisitions*.',
    ].join('\n');
  }

  if (asksAboutBandhkam) {
    return [
      '**UDCPR Bandhkam Parwanagi (Building Permission) Guide**',
      '- **Pre-requisites:** Parcel must have an **APPROVED** verification status, **CLEAR** encumbrance (no Bank Mortgage / Court Stay / Govt Freeze), and compliant NA land-use.',
      '- **Automated DCR Pre-Check:** Run the instant FSI, ground coverage, setback, and development fee check on *Building Permissions* before submitting.',
      '- **Stages:** `SUBMITTED` -> Officer Technical Scrutiny (`OFFICER_RECOMMENDED`) -> Admin issues **Commencement Certificate (CC)** -> Officer certifies **Plinth Verification** -> Final **QR Occupancy Certificate (OC)**.',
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

  if (snapshot && asksAboutAccountSummary) {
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

    const normalizedHistory: ChatHistoryItem[] = [];
    for (const item of sanitizedHistory) {
      if (normalizedHistory.length === 0 && item.role !== 'user') {
        continue;
      }
      const prev = normalizedHistory[normalizedHistory.length - 1];
      if (prev && prev.role === item.role) {
        prev.text = `${prev.text}\n\n${item.text}`;
      } else {
        normalizedHistory.push({ ...item });
      }
    }
    if (normalizedHistory.length > 0 && normalizedHistory[normalizedHistory.length - 1].role === 'user') {
      normalizedHistory.pop();
    }

    const systemInstruction = `${GEOTRUST_SYSTEM_INSTRUCTION}\n\n${buildLanguageDirective(
      selectedLanguage
    )}${userContext}`;

    const contents = [
      ...normalizedHistory.map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: 'user' as const,
        parts: [{ text: trimmedMessage }],
      },
    ];

    const ai = new GoogleGenAI({ apiKey });
    const modelName = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const GEMINI_TIMEOUT_MS = 8000;

    let replyText = '';
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          controller.abort();
          reject(new Error(`Gemini API request timed out after ${GEMINI_TIMEOUT_MS}ms`));
        }, GEMINI_TIMEOUT_MS);
      });

      const response = await Promise.race([
        ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            temperature: 0.4,
            maxOutputTokens: 800,
            abortSignal: controller.signal,
          },
        }),
        timeoutPromise,
      ]);

      replyText = (typeof response.text === 'string' ? response.text : '')?.trim() || '';
    } catch (modelErr: any) {
      const status =
        modelErr?.status ?? modelErr?.statusCode ?? modelErr?.code ?? 'UNKNOWN';
      const errMsg =
        modelErr?.name === 'AbortError' || controller.signal.aborted
          ? `Timed out after ${GEMINI_TIMEOUT_MS}ms`
          : String(modelErr?.message || modelErr || 'Unknown Gemini error');
      console.error(
        `GeoTrust Assistant Gemini failure [model=${modelName}, status=${status}]: ${errMsg}`
      );
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    if (!replyText) {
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
