#!/usr/bin/env node
/**
 * Seed Firestore with the RSC catalogue: vendors, two realtors, their tips, and
 * one invite code.
 *
 * Safe by default — it refuses to touch a real project unless you pass
 * `--project <id>` explicitly, so the common mistake (seeding production while
 * meaning to seed the emulator) is not possible by accident.
 *
 *   # emulator (default)
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/seed.js
 *
 *   # a real project, deliberately
 *   node scripts/seed.js --project homehub-49c95
 */

// firebase-admin is a Cloud Functions dependency, not an app one, so resolve it
// from functions/node_modules when the app root does not have it.
const path = require('path');
let admin;
try {
  admin = require('firebase-admin');
} catch {
  try {
    admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  } catch {
    console.error(
      'firebase-admin not found. Install it once with:\n' +
      '  cd functions && npm install',
    );
    process.exit(1);
  }
}

const args      = process.argv.slice(2);
const projectIx = args.indexOf('--project');
const project   = projectIx !== -1 ? args[projectIx + 1] : null;
const emulator  = process.env.FIRESTORE_EMULATOR_HOST;

if (!emulator && !project) {
  console.error(
    'Refusing to run: set FIRESTORE_EMULATOR_HOST to seed the emulator, or pass\n' +
    '--project <id> to seed a real project on purpose.',
  );
  process.exit(1);
}

// The emulator partitions data by project id, so this has to match whatever the
// emulator was started with (`--project`) or the seed lands in a namespace
// nothing reads from.
const emulatorProject =
  process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT || 'demo-rsc';

admin.initializeApp({ projectId: project ?? emulatorProject });
const db = admin.firestore();

// ─── Dates, relative to today ────────────────────────────────────────────────
// Same rule as the app fixtures: never hard-code a date into demo content, or it
// silently goes stale.
const dateIn = (days) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
};
const longDate  = (d) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const shortDate = (d) => d.toLocaleDateString('en-US', { month: 'short',  day: 'numeric', year: 'numeric' });

// Two realtors, because almost everything worth asserting is "my pipeline, not
// yours": Sarah's buyers must not show up in Mike's dashboard, and Mike's leads
// must not be readable with Sarah's credentials. One realtor cannot prove that.
const REALTOR_UID  = 'seed-realtor-sarah';
const REALTOR2_UID = 'seed-realtor-mike';

/** Minted by `approveUser` in production; fixed here so leads can reference them. */
const REALTOR_ID  = 'RA1180244';
const REALTOR2_ID = 'RA2049317';

const VENDORS = [
  { id: 'security',  name: 'Home Security',      icon: '🛡️', vendor: 'SecureHome Systems',  rating: 4.8, reviews: 142, tier: 'premium', tagline: 'Home Security & Smart Monitoring', serving: 'Denver Metro',  since: '2014', phone: '(720) 555-0410',
    about: "Denver's top-rated home security company since 2014. We specialize in smart monitoring, professional installation, and 24/7 customer support. Over 5,000 homes protected in the Denver metro area.",
    offerings: ['Smart doorbell & camera installation', '24/7 professional monitoring', 'Smart lock & keypad entry', 'Motion & glass-break sensors', 'Mobile app control'] },
  { id: 'painting',  name: 'Interior Painting',  icon: '🖌️', vendor: 'FreshCoat Painters',   rating: 4.6, reviews: 89,  tier: 'premium', tagline: 'Interior & Exterior Painting',    serving: 'Front Range',   since: '2011', phone: '(720) 555-0433',
    about: 'Family-run painting crew serving the Front Range for over a decade. Low-VOC paints, dust-free prep, and a two-year workmanship warranty on every job.',
    offerings: ['Full interior repaint', 'Cabinet refinishing', 'Trim & door enamel', 'Drywall repair & texture match', 'Low-VOC and pet-safe options'] },
  { id: 'solar',     name: 'Solar Installation', icon: '☀️', vendor: 'SunPower Denver',      rating: 4.9, reviews: 204, tier: 'premium', tagline: 'Rooftop Solar & Battery Storage', serving: 'Colorado',      since: '2009', phone: '(720) 555-0455',
    about: 'Colorado solar specialists with 200+ installations a year. We handle permitting, utility interconnection, and every available state and federal incentive.',
    offerings: ['Rooftop solar design & install', 'Battery backup systems', 'Utility interconnection paperwork', 'Federal & state incentive filing', '25-year panel warranty'] },
  { id: 'tornado',   name: 'Tornado Shelter',    icon: '🌪️', vendor: 'SafeRoom Colorado',    rating: 4.7, reviews: 61,  tier: 'premium', tagline: 'Storm Shelters & Safe Rooms',     serving: 'Denver Metro',  since: '2016', phone: '(720) 555-0478',
    about: 'FEMA P-361 compliant safe rooms, installed in a single day. Garage-floor and below-grade options engineered for Colorado wind loads.',
    offerings: ['FEMA-compliant safe rooms', 'Garage floor shelters', 'Below-grade installation', 'Engineering & permit package', 'Same-day install'] },
  { id: 'ev',        name: 'EV Charging',        icon: '🔌', vendor: 'VoltUp Installers',    rating: 4.8, reviews: 97,  tier: 'premium', tagline: 'Level 2 EV Charger Installation', serving: 'Denver Metro',  since: '2018', phone: '(720) 555-0491',
    about: 'Licensed electricians focused entirely on EV charging. Panel assessment, permit, and install handled end to end, usually within a week.',
    offerings: ['Level 2 charger install', 'Panel load assessment', 'Sub-panel upgrades', 'Permit & inspection handling', 'Utility rebate filing'] },
  { id: 'smarthome', name: 'Smart Home',         icon: '🏠', vendor: 'ConnectedLiving',      rating: 4.5, reviews: 73,  tier: 'premium', tagline: 'Whole-Home Automation',           serving: 'Front Range',   since: '2017', phone: '(720) 555-0502',
    about: 'We make the whole house work together — lighting, climate, blinds and audio on one app, set up before you move in.',
    offerings: ['Smart thermostat & sensors', 'Lighting automation', 'Motorized blinds', 'Multi-room audio', 'Single-app setup & training'] },

  { id: 'cleaning',  name: 'Home Cleaning',      icon: '🧹', vendor: 'SparklePro Cleaning',  rating: 4.9, reviews: 318, tier: 'local',   tagline: 'Move-In Deep Cleaning',           serving: 'Denver Metro',  since: '2013', phone: '(720) 555-0518',
    about: 'Move-in specialists. We clean the places nobody else does — inside cabinets, appliance interiors, vents and window tracks — before your furniture arrives.',
    offerings: ['Move-in deep clean', 'Inside cabinets & drawers', 'Appliance interiors', 'Window tracks & vents', 'Eco-friendly products'] },
  { id: 'lawn',      name: 'Lawn Care',          icon: '🌿', vendor: 'GreenScape Lawn',      rating: 4.7, reviews: 176, tier: 'local',   tagline: 'Lawn & Landscape Maintenance',    serving: 'South Metro',   since: '2015', phone: '(720) 555-0524',
    about: 'Weekly and biweekly lawn care with sprinkler startup, aeration and seasonal cleanups. One crew, same day each week.',
    offerings: ['Weekly mowing & edging', 'Sprinkler startup & blowout', 'Core aeration & overseed', 'Spring & fall cleanup', 'Fertilization program'] },
  { id: 'pest',      name: 'Pest Control',       icon: '🐜', vendor: 'ShieldGuard Pest',     rating: 4.6, reviews: 142, tier: 'local',   tagline: 'Preventive Pest Management',      serving: 'Denver Metro',  since: '2012', phone: '(720) 555-0537',
    about: 'Quarterly preventive treatment with pet-safe products, plus a same-week callback if anything shows up between visits.',
    offerings: ['Quarterly preventive service', 'Mice & vole exclusion', 'Spider & ant treatment', 'Wasp nest removal', 'Pet-safe application'] },
  { id: 'hvac',      name: 'HVAC Service',       icon: '🌡️', vendor: 'ClimateRight HVAC',   rating: 4.8, reviews: 211, tier: 'local',   tagline: 'Heating & Cooling Service',       serving: 'Front Range',   since: '2008', phone: '(720) 555-0549',
    about: 'Furnace and AC tune-ups, duct sealing and humidifier installs. Same-day emergency service through the winter.',
    offerings: ['Furnace tune-up & safety check', 'AC service & recharge', 'Duct sealing', 'Whole-home humidifier', 'Emergency same-day service'] },
  { id: 'plumbing',  name: 'Plumbing',           icon: '🚰', vendor: 'FlowFix Plumbing',     rating: 4.7, reviews: 158, tier: 'local',   tagline: 'Residential Plumbing',            serving: 'Denver Metro',  since: '2010', phone: '(720) 555-0556',
    about: 'Water heaters, fixture swaps and whole-home filtration. Flat-rate quotes before any work starts.',
    offerings: ['Water heater replacement', 'Fixture & faucet install', 'Whole-home water filtration', 'Leak detection', 'Flat-rate quoting'] },
  { id: 'handyman',  name: 'Handyman',           icon: '🔨', vendor: 'FixItAll Services',    rating: 4.5, reviews: 124, tier: 'local',   tagline: 'Punch-List Repairs',              serving: 'Denver Metro',  since: '2014', phone: '(720) 555-0563',
    about: 'The inspection punch list, handled in one visit. TV mounting, shelving, door adjustments, caulking and the ten small things you noticed at the walk-through.',
    offerings: ['Inspection punch-list repairs', 'TV & shelf mounting', 'Door & cabinet adjustment', 'Caulking & grout refresh', 'Childproofing'] },
];

const TIPS = [
  { id: 'tip-checklist', title: '🏠 Move-In Checklist', category: 'CLOSING',  offset: -1,
    body: 'Two weeks to your walk-through! Bring a phone charger to test outlets, run every faucet, and open every window. Photograph anything that needs attention.' },
  { id: 'tip-freeze',    title: '❄️ Freeze Warning',    category: 'SEASONAL', offset: -4,
    body: "Cover your exterior spigots before tonight's freeze. Burst pipes can cause serious damage — takes only 5 minutes with foam covers from any hardware store!" },
  { id: 'tip-closing',   title: '🔑 Closing Day Prep',  category: 'CLOSING',  offset: -9,
    body: "Bring a government-issued photo ID and your certified funds. I'll handle the rest — see you at the title office!" },
  { id: 'tip-sprinkler', title: '🌱 Seasonal Tip',      category: 'SEASONAL', offset: -16,
    body: 'Time to schedule your sprinkler startup and first aeration. Getting on the calendar early means better slots and better pricing.' },
  { id: 'tip-fall',      title: '🍂 Fall Maintenance',  category: 'SEASONAL', offset: -23,
    body: 'Clean your gutters and have the furnace serviced before the first cold snap. Both are far cheaper as maintenance than as emergencies.' },
];

// ─── Dashboard data ──────────────────────────────────────────────────────────
//
// The dashboards derive their stats from these collections rather than reading
// stored counters, so the numbers only look right if the underlying buyers,
// leads and colleague referrals actually exist.

const ADMIN_UID  = 'seed-admin-alex';
const VENDOR_UID = 'seed-vendor-securehome';

/** The vendor user's `vendorId` is the id of their `vendors` listing. */
const VENDOR_LISTING_ID = 'security';

/**
 * `referrer` keys into REFERRERS below rather than naming a role, because both
 * referrers are realtors now — the split is which realtor, not which role.
 */
const BUYERS = [
  { uid: 'seed-buyer-alex',   name: 'Alex Martinez',  address: '4821 Maple Ave, Denver',  walk: 14, close: 57, referrer: 'sarah', joined: -3 },
  { uid: 'seed-buyer-jordan', name: 'Jordan Lee',     address: '1190 Pine St, Aurora',    walk: 17, close: 68, referrer: 'sarah', joined: -9 },
  { uid: 'seed-buyer-tara',   name: 'Tara Nakamura',  address: '77 Cedar Ct, Lakewood',   walk: 3,  close: 6,  referrer: 'sarah', joined: -40 },
  { uid: 'seed-buyer-bianca', name: 'Bianca Wu',      address: '5502 Elm Dr, Littleton',  walk: 25, close: 90, referrer: 'mike',  joined: -2 },
  { uid: 'seed-buyer-omar',   name: 'Omar Haddad',    address: '318 Birch Rd, Golden',    walk: 21, close: 74, referrer: 'mike',  joined: -12 },
];

const REFERRERS = {
  sarah: { uid: REALTOR_UID,  name: 'Sarah Johnson', realtorId: REALTOR_ID },
  mike:  { uid: REALTOR2_UID, name: 'Mike Thompson', realtorId: REALTOR2_ID },
};

/**
 * Peer realtors who joined through Mike's referral link.
 *
 * `referredByUid` no longer authorises anything: the rules branch that let a
 * professional list the peers they referred went with the inspector role (the
 * colleague-referral discount was only ever an inspector-dashboard feature, and
 * no signup path ever wrote the field). These rows are kept so the emulator
 * suite can assert that the *deny* holds — a client listing on `referredByUid`
 * must now fail against real matching documents, not against an empty
 * collection, which would pass for the wrong reason.
 */
const COLLEAGUES = [
  { uid: 'seed-realtor-dana',  name: 'Dana Whitfield', brokerage: 'Summit Property Group', joined: -21 },
  { uid: 'seed-realtor-raj',   name: 'Raj Patel',      brokerage: 'Patel Realty',          joined: -44 },
  { uid: 'seed-realtor-chris', name: 'Chris Boland',   brokerage: 'Boland Real Estate',    joined: -70 },
];

/**
 * Leads against the SecureHome listing. Statuses are spread deliberately: the
 * conversion-rate tile divides won by (won + lost), and the fee tile only counts
 * leads won this month, so a mix is needed to prove the arithmetic.
 */
const LEADS = [
  { id: 'seed-lead-alex',   buyer: 'seed-buyer-alex',   status: 'vendor_selected',  created: -1,  fee: 3000 },
  { id: 'seed-lead-jordan', buyer: 'seed-buyer-jordan', status: 'vendor_contacted', created: -6,  fee: 3000 },
  { id: 'seed-lead-tara',   buyer: 'seed-buyer-tara',   status: 'quoted',           created: -11, fee: 3000 },
  { id: 'seed-lead-bianca', buyer: 'seed-buyer-bianca', status: 'closed_won',       created: -4,  fee: 3000 },
  { id: 'seed-lead-omar',   buyer: 'seed-buyer-omar',   status: 'closed_lost',      created: -13, fee: 3000 },
];

const PHONES = {
  'seed-buyer-alex':   '(555) 849-2210',
  'seed-buyer-jordan': '(555) 849-3311',
  'seed-buyer-tara':   '(555) 849-4422',
  'seed-buyer-bianca': '(555) 849-5533',
  'seed-buyer-omar':   '(555) 849-6644',
};

const initialsOf = (name) =>
  name.split(' ').map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 2);

async function main() {
  const target = emulator ? `emulator at ${emulator}` : `project ${project}`;
  console.log(`Seeding ${target}…\n`);

  const batch = db.batch();

  // Professionals. Approved, so they can issue invites immediately.
  //
  // Mike deliberately carries no monthlyImpressions/monthlyAttribution while
  // Sarah does: `fetchRealtorDashboard` shows a dash rather than a fabricated
  // number when the analytics counters are absent, and that branch needs a
  // fixture too. Don't "complete" his document.
  batch.set(db.collection('users').doc(REALTOR2_UID), {
    uid: REALTOR2_UID, role: 'realtor', name: 'Mike Thompson',
    email: 'mike@thompsonrealty.example', phone: '(720) 555-0164',
    brokerage: 'Thompson Realty Group', realtorId: REALTOR2_ID,
    approved: true,
    subscriptionPlan: 'premium',
    subscriptionRate: 29.99,
    subscriptionRenewsAt: admin.firestore.Timestamp.fromDate(dateIn(12)),
    subscriptionStart:    admin.firestore.Timestamp.fromDate(dateIn(-227)),
    createdAt: admin.firestore.Timestamp.fromDate(dateIn(-227)),
  });

  batch.set(db.collection('users').doc(REALTOR_UID), {
    uid: REALTOR_UID, role: 'realtor', name: 'Sarah Johnson',
    email: 'sarah@kw.example', phone: '(720) 555-0182',
    brokerage: 'Keller Williams Realty', realtorId: REALTOR_ID,
    approved: true,
    subscriptionPlan: 'premium',
    subscriptionRate: 29.99,
    subscriptionStart: admin.firestore.Timestamp.fromDate(dateIn(-227)),
    // Analytics counters the dashboard reads; maintained server-side in
    // production, stubbed here so the tiles have something real to show.
    monthlyImpressions: 1247,
    monthlyAttribution: 47,
    createdAt: admin.firestore.Timestamp.fromDate(dateIn(-227)),
  });

  // The vendor account behind the SecureHome listing. `vendorId` is the id of
  // their `vendors` document — that is the link the dashboard follows.
  batch.set(db.collection('users').doc(VENDOR_UID), {
    uid: VENDOR_UID, role: 'vendor', name: 'SecureHome Systems',
    email: 'ops@securehome.example', phone: '(720) 555-0410',
    vendorId: VENDOR_LISTING_ID,
    approved: true,
    subscriptionPlan: 'premium',
    subscriptionRate: 149,
    subscriptionRenewsAt: admin.firestore.Timestamp.fromDate(dateIn(9)),
    createdAt: admin.firestore.Timestamp.fromDate(dateIn(-160)),
  });

  // The platform administrator. Without one, nobody can approve an application
  // and the whole professional funnel dead-ends at ApprovalPending.
  batch.set(db.collection('users').doc(ADMIN_UID), {
    uid: ADMIN_UID, role: 'admin', name: 'Alex Rivera',
    email: 'alex@rsctechnologies.example', phone: '(720) 555-0100',
    approved: true,
    createdAt: admin.firestore.Timestamp.fromDate(dateIn(-300)),
  });

  // Applications awaiting review. The BrightGuard one deliberately collides with
  // SecureHome's Denver security holding, so the approval screen's collision
  // warning has something real to catch.
  const PENDING = [
    { uid: 'seed-pend-priya',  role: 'realtor', name: 'Priya Raman',
      email: 'priya@ramanrealty.example', phone: '(720) 555-0611',
      brokerage: 'Raman Realty Group', applied: -1,
      // Realtor applications carry a NAR membership id. `approveUser` claims it
      // in `nrdsRegistry` inside the approval transaction, so the approval
      // tests exercise the claim rather than the "no id on file" fallback.
      nrdsId: '412880537' },
    { uid: 'seed-pend-bright', role: 'vendor', name: 'BrightGuard Security',
      email: 'ops@brightguard.example', phone: '(720) 555-0622',
      vendorId: 'security-brightguard', serviceId: 'security',
      metro: 'Denver Metro', requestedTier: 'tier1', applied: -1 },
    { uid: 'seed-pend-tom',    role: 'realtor', name: 'Tom Ellison',
      email: 'tom@summitrealty.example', phone: '(720) 555-0633',
      brokerage: 'Summit Realty Group', applied: -2 },
    { uid: 'seed-pend-clear',  role: 'vendor', name: 'ClearView Windows',
      email: 'hello@clearview.example', phone: '(720) 555-0644',
      vendorId: 'cleaning-clearview', serviceId: 'cleaning',
      metro: 'Boulder', requestedTier: 'page2', applied: -4 },
  ];

  for (const a of PENDING) {
    const { applied, ...rest } = a;
    batch.set(db.collection('users').doc(a.uid), {
      ...rest,
      approved: false,
      createdAt: admin.firestore.Timestamp.fromDate(dateIn(applied)),
    });
  }

  // Existing exclusive holdings. Doc ids match the `${serviceId}__${metro}`
  // convention the approveUser function uses, so a colliding claim actually fails.
  const HOLDINGS = [
    { serviceId: 'security', metro: 'Denver Metro', uid: VENDOR_UID,
      vendorId: VENDOR_LISTING_ID, name: 'SecureHome Systems', since: -160 },
    { serviceId: 'solar',    metro: 'Denver Metro', uid: 'seed-vendor-sun',
      vendorId: 'solar',    name: 'SunPower Denver',  since: -120 },
    { serviceId: 'shelter',  metro: 'Denver Metro', uid: 'seed-vendor-safe',
      vendorId: 'shelter',  name: 'SafeRoom Colorado', since: -98 },
  ];

  for (const h of HOLDINGS) {
    const key = `${h.serviceId}__${h.metro.trim().toLowerCase().replace(/\s+/g, '-')}`;
    batch.set(db.collection('territories').doc(key), {
      serviceId: h.serviceId, metro: h.metro,
      vendorUid: h.uid, vendorId: h.vendorId, vendorName: h.name,
      tier: 'tier1',
      claimedAt: admin.firestore.Timestamp.fromDate(dateIn(h.since)),
    });
  }

  // Fraud flags for the monitor.
  const FLAGS = [
    { id: 'seed-flag-dup', type: 'duplicate_address', severity: 'high',
      description: '4821 Maple Ave, Denver submitted by two different realtors within 24 hours.',
      subjectName: 'Mike Thompson', detected: -1, resolved: false },
    { id: 'seed-flag-vol', type: 'volume_spike', severity: 'medium',
      description: 'Dana Whitfield submitted 17 referrals this week against a 4-per-week average.',
      subjectName: 'Dana Whitfield', detected: -2, resolved: false },
    { id: 'seed-flag-self', type: 'self_referral', severity: 'low',
      description: 'Invite redeemed from the same device that issued it.',
      subjectName: 'QuickFix Handyman', detected: -19, resolved: true },
  ];

  for (const f of FLAGS) {
    const { id, detected, ...rest } = f;
    batch.set(db.collection('fraudFlags').doc(id), {
      ...rest,
      detectedAt: admin.firestore.Timestamp.fromDate(dateIn(detected)),
    });
  }

  // Buyers, each linked to the realtor who referred them.
  for (const b of BUYERS) {
    const referrer = REFERRERS[b.referrer];
    batch.set(db.collection('users').doc(b.uid), {
      uid: b.uid, role: 'buyer', name: b.name,
      email: `${b.uid.replace('seed-buyer-', '')}@example.com`,
      phone: PHONES[b.uid] ?? '',
      approved: true, onboarded: true,
      // `invitedByUid` is the read grant: the `users` rules let a professional
      // read the buyers they brought in, and only those.
      invitedByUid: referrer.uid,
      // Both referrers are realtors now, so the role tag is constant — the
      // per-buyer split is *which* realtor, which `invitedByUid` already says.
      invitedByRole: 'realtor',
      profile: {
        firstName:   b.name.split(' ')[0],
        lastName:    b.name.split(' ').slice(1).join(' '),
        email:       `${b.uid.replace('seed-buyer-', '')}@example.com`,
        phone:       PHONES[b.uid] ?? '',
        address:     b.address,
        walkThrough: longDate(dateIn(b.walk)),
        closingDate: longDate(dateIn(b.close)),
      },
      createdAt: admin.firestore.Timestamp.fromDate(dateIn(b.joined)),
    });
  }

  // Peer realtors carrying `referredByUid` — kept as *deny* fixtures, not as a
  // feature. See the COLLEAGUES comment above for why they must keep existing.
  for (const c of COLLEAGUES) {
    batch.set(db.collection('users').doc(c.uid), {
      uid: c.uid, role: 'realtor', name: c.name,
      email: `${c.uid.replace('seed-realtor-', '')}@example.com`,
      brokerage: c.brokerage,
      realtorId: `RA00${Math.abs(c.joined)}000`,
      approved: true,
      referredByUid: REALTOR2_UID,
      createdAt: admin.firestore.Timestamp.fromDate(dateIn(c.joined)),
    });
  }

  // Leads into the SecureHome inbox.
  for (const l of LEADS) {
    const buyer    = BUYERS.find((b) => b.uid === l.buyer);
    const referrer = REFERRERS[buyer.referrer];
    batch.set(db.collection('leads').doc(l.id), {
      buyerUid:        l.buyer,
      buyerName:       buyer.name,
      buyerPhone:      PHONES[l.buyer] ?? '',
      propertyAddress: buyer.address,
      walkThrough:     admin.firestore.Timestamp.fromDate(dateIn(buyer.walk)),
      vendorId:        VENDOR_LISTING_ID,
      vendorCategory:  'Home Security',
      // Both attribution paths, exactly as `requestQuote` stamps them: the
      // referrer's uid *and* the realtorId resolved off their user document.
      // The rules authorise a read on either, because the two can disagree —
      // a lead generated while the referrer was still pending approval carries
      // only `referrerUid`, and the id is never backfilled.
      referrerUid:     referrer.uid,
      realtorId:       referrer.realtorId,
      status:          l.status,
      leadFee:         l.fee,
      // Despite the name, this is the referral share stamped on *every* lead by
      // `onLeadCreated` — realtor- and buyer-app-sourced alike. It is not an
      // inspector field and does not go anywhere.
      inspectorEarning: Math.round(l.fee * 0.8),
      createdAt:       admin.firestore.Timestamp.fromDate(dateIn(l.created)),
      updatedAt:       admin.firestore.Timestamp.fromDate(dateIn(l.created)),
    });
  }

  // Public projections. In a deployed environment the `syncPublicProfile`
  // trigger writes these; the seed does it directly so the data is complete even
  // when only the Firestore emulator is running.
  batch.set(db.collection('publicProfiles').doc(REALTOR2_UID), {
    uid: REALTOR2_UID, role: 'realtor', name: 'Mike Thompson',
    initials: 'MT', brokerage: 'Thompson Realty Group', phone: '(720) 555-0164',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  batch.set(db.collection('publicProfiles').doc(VENDOR_UID), {
    uid: VENDOR_UID, role: 'vendor', name: 'SecureHome Systems',
    initials: 'SS', brokerage: '', phone: '(720) 555-0410',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  batch.set(db.collection('publicProfiles').doc(REALTOR_UID), {
    uid: REALTOR_UID, role: 'realtor', name: 'Sarah Johnson',
    initials: 'SJ', brokerage: 'Keller Williams Realty', phone: '(720) 555-0182',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  for (const v of VENDORS) {
    const { id, ...rest } = v;
    batch.set(db.collection('vendors').doc(id), {
      ...rest,
      discount: 50,
      verified: true,
      approved: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }

  for (const t of TIPS) {
    const { id, offset, ...rest } = t;
    batch.set(db.collection('tips').doc(id), {
      ...rest,
      authorUid:   REALTOR_UID,
      author:      'Sarah Johnson',
      initials:    'SJ',
      date:        shortDate(dateIn(offset)),
      publishedAt: admin.firestore.Timestamp.fromDate(dateIn(offset)),
    });
  }

  // Every buyer arrived through an invite, so give each one a redeemed invite
  // record. Without these, "Total Referrals" reads 0 next to a populated buyer
  // list, which is technically right and obviously wrong.
  for (const b of BUYERS) {
    const referrer = REFERRERS[b.referrer];
    batch.set(db.collection('invites').doc(`RSC-${b.uid.slice(-5).toUpperCase()}`), {
      code:          `RSC-${b.uid.slice(-5).toUpperCase()}`,
      createdByUid:  referrer.uid,
      createdByName: referrer.name,
      createdByRole: 'realtor',
      buyerName:     b.name,
      redeemedByUid: b.uid,
      redeemedAt:    admin.firestore.Timestamp.fromDate(dateIn(b.joined)),
      expiresAt:     admin.firestore.Timestamp.fromDate(dateIn(b.joined + 90)),
      createdAt:     admin.firestore.Timestamp.fromDate(dateIn(b.joined - 1)),
    });
  }

  // A known unredeemed code, so the buyer flow can be exercised immediately.
  batch.set(db.collection('invites').doc('RSC-DEMO1'), {
    code: 'RSC-DEMO1',
    createdByUid:  REALTOR_UID,
    createdByName: 'Sarah Johnson',
    createdByRole: 'realtor',
    brokerage:     'Keller Williams Realty',
    phone:         '(720) 555-0182',
    expiresAt:     admin.firestore.Timestamp.fromDate(dateIn(90)),
    createdAt:     admin.firestore.FieldValue.serverTimestamp(),
  });

  await batch.commit();

  // Sign-in accounts for the seeded professionals.
  //
  // Emulator only, and hard-gated: these are fixed, published passwords, so
  // creating them against a real project would hand anyone an approved account.
  if (emulator && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    const logins = [
      { uid: REALTOR2_UID,  email: 'mike@thompsonrealty.example' },
      { uid: REALTOR_UID,   email: 'sarah@kw.example' },
      { uid: VENDOR_UID,    email: 'ops@securehome.example' },
      { uid: ADMIN_UID,     email: 'alex@rsctechnologies.example' },
      // A buyer too. Without one the entire buyer experience — five tabs, the
      // vendor catalogue, quote requests, moving supplies — could only be
      // reached by minting an invite as a realtor and redeeming it, which made
      // the largest part of the app the hardest part to look at. The email must
      // match the `users` document, which derives it from the uid.
      { uid: 'seed-buyer-alex', email: 'alex@example.com' },
    ];

    for (const l of logins) {
      try {
        await admin.auth().createUser({ uid: l.uid, email: l.email, password: 'secret123' });
      } catch (e) {
        // Re-running the seed is normal; the account already existing is fine.
        if (e.code !== 'auth/uid-already-exists' && e.code !== 'auth/email-already-exists') throw e;
      }
    }
    console.log(`  ${logins.length} emulator logins (password: secret123)`);
    logins.forEach((l) => console.log(`      ${l.email}`));
  } else if (emulator) {
    console.log('  (set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 to also create sign-in accounts)');
  }

  console.log(`  ${VENDORS.length} vendors (${VENDORS.filter((v) => v.tier === 'premium').length} premium, ${VENDORS.filter((v) => v.tier === 'local').length} local)`);
  console.log(`  ${TIPS.length} tips from Sarah Johnson`);
  console.log('  3 professionals: Sarah Johnson (realtor), Mike Thompson (realtor), SecureHome (vendor)');
  console.log(`  ${BUYERS.length} buyers · ${COLLEAGUES.length} peer realtors · ${LEADS.length} leads`);
  console.log('  1 admin: Alex Rivera · 4 pending applications · 3 territories · 3 fraud flags');
  console.log('      (BrightGuard Security collides with SecureHome on Denver security)');
  console.log('  1 invite code: RSC-DEMO1');
  console.log(`\nBuyer walk-through would be ${longDate(dateIn(14))}, closing ${longDate(dateIn(57))}.`);
  console.log('\nDone.');
}

main().catch((e) => {
  console.error('Seed failed:', e.message);
  process.exit(1);
});
