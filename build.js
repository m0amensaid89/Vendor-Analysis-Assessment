// Vendor Analysis builder - parses CSV and outputs deliverables
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const raw = fs.readFileSync(path.join(ROOT, 'vendors_raw.csv'), 'utf8');

// Simple CSV parse (handles quoted fields with commas)
function parseCSV(text) {
  const rows = [];
  let cur = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') { inQ = false; }
      else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ',') { cur.push(field); field = ''; }
      else if (c === '\n') { cur.push(field); rows.push(cur); cur = []; field = ''; }
      else if (c === '\r') { /* skip */ }
      else field += c;
    }
  }
  if (field.length || cur.length) { cur.push(field); rows.push(cur); }
  return rows;
}

const rows = parseCSV(raw);
const header = rows.shift();

// Build vendor objects
const vendors = [];
for (const r of rows) {
  if (!r[0] || !r[0].trim()) continue;
  const name = r[0].trim();
  const spendStr = (r[2] || '').replace(/[\$,]/g, '').trim();
  const spend = parseFloat(spendStr) || 0;
  vendors.push({ name, spend });
}

// ============ Categorization Rules ============
// Each rule: regex/test -> {dept, desc, rec, rationale, savingsPct}
// Order matters - more specific rules first

const lc = s => s.toLowerCase();

function classify(name) {
  const n = lc(name);

  // ===== SALESFORCE & CRM (top spend) =====
  if (/salesforce/.test(n)) return {
    dept: 'Sales', desc: 'CRM platform (sales/service cloud)',
    rec: 'Optimize',
    rationale: 'Largest single line item ($3.1M). Renegotiate enterprise agreement, audit unused seats/clouds, consider edition downgrade for non-power users.',
    savingsPct: 0.20
  };

  // ===== TRAVEL & EXPENSE =====
  if (/navan|tripactions/.test(n)) return {
    dept: 'G&A', desc: 'Corporate travel & expense management (Navan/TripActions)',
    rec: 'Consolidate',
    rationale: 'Two Navan entities billed separately (Tripactions Inc + Navan Inc). Consolidate to single global contract; enforce policy compliance to reduce T&E volume.',
    savingsPct: 0.15
  };

  // ===== PROFESSIONAL SERVICES / AUDIT / LEGAL =====
  if (/^bdo|bdo llp|bdo /.test(n)) return {
    dept: 'Finance', desc: 'Big-4-adjacent audit/tax/advisory firm',
    rec: 'Consolidate', rationale: 'Multiple Tier-1 accountancy firms engaged (BDO, RSM, Grant Thornton, PwC, Crowe). Consolidate to 1-2 firms via competitive RFP.',
    savingsPct: 0.25
  };
  if (/^rsm |rsm uk|rsm /.test(n)) return {
    dept: 'Finance', desc: 'Corporate finance / audit advisory',
    rec: 'Consolidate', rationale: 'Overlaps with BDO/Grant Thornton/PwC. Consolidate audit & tax to 1-2 firms.',
    savingsPct: 0.25
  };
  if (/grant thornton/.test(n)) return {
    dept: 'Finance', desc: 'Audit, tax and advisory firm',
    rec: 'Consolidate', rationale: 'Overlapping audit/advisory coverage. Bundle with primary accountancy partner.',
    savingsPct: 0.25
  };
  if (/pricewaterhousecoopers|pwc/.test(n)) return {
    dept: 'Finance', desc: 'Big 4 audit/tax/advisory firm',
    rec: 'Consolidate', rationale: 'Duplicative with BDO/RSM/Grant Thornton. Select single statutory audit partner.',
    savingsPct: 0.20
  };
  if (/crowe horwath/.test(n)) return {
    dept: 'Finance', desc: 'Audit firm (Croatia entity)',
    rec: 'Consolidate', rationale: 'Local statutory audit; fold under group audit RFP.',
    savingsPct: 0.15
  };
  if (/houlihan lokey/.test(n)) return {
    dept: 'Finance', desc: 'Investment banking / M&A advisory',
    rec: 'Optimize', rationale: 'Transaction advisory - one-time or deal-related. Validate ongoing need post-acquisition.',
    savingsPct: 0.50
  };
  if (/vector capital/.test(n)) return {
    dept: 'Finance', desc: 'Capital markets / M&A advisory',
    rec: 'Optimize', rationale: 'Deal-related advisory; re-scope post-close.',
    savingsPct: 0.50
  };
  if (/4i advisory|4i management consulting/.test(n)) return {
    dept: 'Finance', desc: 'India tax & corporate advisory',
    rec: 'Consolidate', rationale: 'India advisory - consolidate with global tax provider.',
    savingsPct: 0.20
  };
  if (/eurofast/.test(n)) return {
    dept: 'Finance', desc: 'Regional tax & compliance advisory (Greece)',
    rec: 'Consolidate', rationale: 'Consolidate under global tax services contract.',
    savingsPct: 0.20
  };
  if (/taxstudio/.test(n)) return {
    dept: 'Finance', desc: 'Tax compliance advisor',
    rec: 'Consolidate', rationale: 'Sub-scale tax provider - consolidate.',
    savingsPct: 0.20
  };
  if (/intertrust|acclime|capitol services|orionw/.test(n)) return {
    dept: 'Finance', desc: 'Corporate secretarial / entity management',
    rec: 'Consolidate', rationale: 'Multiple corp-sec providers across jurisdictions. Consolidate to global provider (e.g., TMF/Vistra).',
    savingsPct: 0.20
  };
  if (/granttree/.test(n)) return {
    dept: 'Finance', desc: 'R&D tax credit advisor',
    rec: 'Optimize', rationale: 'Specialist R&D claim work - renegotiate success-fee terms.',
    savingsPct: 0.10
  };
  if (/collards|mcburney|kilgannon|westbrook|pinnacle partnership|computershare|backoffice associates/.test(n)) return {
    dept: 'Finance', desc: 'Accountancy / share registry / outsourced finance',
    rec: 'Consolidate', rationale: 'Fragmented finance vendors; consolidate to primary accountancy partner.',
    savingsPct: 0.20
  };
  if (/national securities depository|bigshare/.test(n)) return {
    dept: 'Finance', desc: 'India share depository / registrar services',
    rec: 'Optimize', rationale: 'Regulatory - low spend, optimize fee schedule.',
    savingsPct: 0.05
  };

  // ===== LEGAL =====
  if (/bisley law|pinsent masons|curzon green|thomas mansfield|quadrant law|klg|kalra legal|landu law|kilgannon|virtual legal counsel|salzano|crossland|induslaw|franklin, gringer|notary|lane ip/.test(n)) return {
    dept: 'G&A', desc: 'External legal counsel (corporate/employment/IP)',
    rec: 'Consolidate', rationale: 'Highly fragmented legal panel across jurisdictions. Establish preferred-firm panel (2-3 firms) with capped rates.',
    savingsPct: 0.20
  };
  if (/zuric i partneri|odvjetnic/.test(n)) return {
    dept: 'G&A', desc: 'Croatia local legal counsel',
    rec: 'Consolidate', rationale: 'Local counsel; fold into regional panel.',
    savingsPct: 0.15
  };

  // ===== INSURANCE =====
  if (/aetna/.test(n)) return {
    dept: 'HR', desc: 'Health insurance carrier (Aetna)',
    rec: 'Consolidate', rationale: 'Multiple health carriers (Aetna/Bupa/Cigna/Allianz/Care/ICICI). Consolidate to 1-2 global carriers via broker RFP.',
    savingsPct: 0.18
  };
  if (/bupa/.test(n)) return {
    dept: 'HR', desc: 'Health insurance carrier (Bupa)',
    rec: 'Consolidate', rationale: 'Overlapping medical coverage with Aetna/Cigna - consolidate to 1-2 carriers.',
    savingsPct: 0.18
  };
  if (/cigna/.test(n)) return {
    dept: 'HR', desc: 'Health insurance carrier (Cigna)',
    rec: 'Consolidate', rationale: 'Duplicative health insurance - consolidate to lead carrier.',
    savingsPct: 0.18
  };
  if (/allianz/.test(n)) return {
    dept: 'HR', desc: 'Workers comp / general insurance (Allianz)',
    rec: 'Consolidate', rationale: 'Multiple Allianz policies (workers comp, life). Consolidate broker placement.',
    savingsPct: 0.15
  };
  if (/jensten/.test(n)) return {
    dept: 'HR', desc: 'Insurance broker (Jensten)',
    rec: 'Consolidate', rationale: 'Broker fee - consolidate broker relationship and re-market policies.',
    savingsPct: 0.20
  };
  if (/care health insurance|icici lombard|cici prudential|clime india/.test(n)) return {
    dept: 'HR', desc: 'India health/life insurance carrier',
    rec: 'Consolidate', rationale: 'India insurance overlap - consolidate to single India carrier.',
    savingsPct: 0.15
  };
  if (/agram life|mercer/.test(n)) return {
    dept: 'HR', desc: 'Life insurance / benefits consulting',
    rec: 'Consolidate', rationale: 'Bundle benefits brokerage with primary HR advisor.',
    savingsPct: 0.15
  };
  if (/icare nsw|vitality works/.test(n)) return {
    dept: 'HR', desc: 'AU workers compensation / wellness',
    rec: 'Optimize', rationale: 'Statutory workers comp; minimize via safety program; bundle wellness.',
    savingsPct: 0.10
  };

  // ===== REAL ESTATE / WORKSPACE =====
  if (/wework/.test(n)) return {
    dept: 'Real Estate', desc: 'Coworking / flex office (WeWork)',
    rec: 'Consolidate', rationale: 'Multiple flex office providers (WeWork/TOG/Gpt Space/Common Desk/Innovent/Tog/Work Easy/Weking). Consolidate to single global FM partner; rightsize footprint to post-COVID utilization.',
    savingsPct: 0.30
  };
  if (/tog uk properties|tog /.test(n)) return {
    dept: 'Real Estate', desc: 'Flex office landlord (The Office Group)',
    rec: 'Consolidate', rationale: 'Overlaps with WeWork & other flex space. Rationalize to single FM partner.',
    savingsPct: 0.30
  };
  if (/zagrebtower/.test(n)) return {
    dept: 'Real Estate', desc: 'Office lease - Zagreb HQ',
    rec: 'Optimize', rationale: 'Renegotiate at next break clause; sublet excess if hybrid utilization low.',
    savingsPct: 0.15
  };
  if (/innovent spaces|work easy space|common desk|gpt space|weking|veniture/.test(n)) return {
    dept: 'Real Estate', desc: 'Coworking / managed office',
    rec: 'Consolidate', rationale: 'Flex office overlap. Consolidate into FM partner agreement.',
    savingsPct: 0.30
  };
  if (/jones lang lasalle|jll|cbre/.test(n)) return {
    dept: 'Real Estate', desc: 'Property / facilities management broker',
    rec: 'Consolidate', rationale: 'Designate single global FM partner.',
    savingsPct: 0.15
  };
  if (/safestore/.test(n)) return {
    dept: 'Real Estate', desc: 'Self-storage',
    rec: 'Terminate', rationale: 'Low-value storage; eliminate and dispose of contents.',
    savingsPct: 1.00
  };
  if (/office move/.test(n)) return {
    dept: 'Real Estate', desc: 'Office relocation services',
    rec: 'Optimize', rationale: 'One-off project cost; ensure not recurring.',
    savingsPct: 0.10
  };
  if (/poles ltd|hanbury manor/.test(n)) return {
    dept: 'Real Estate', desc: 'Hotel/event venue',
    rec: 'Optimize', rationale: 'Likely off-site / event venue. Restrict via T&E policy.',
    savingsPct: 0.40
  };

  // ===== CLOUD / IT INFRASTRUCTURE =====
  if (/amazon web services|aws/.test(n)) return {
    dept: 'IT', desc: 'Public cloud infrastructure (AWS)',
    rec: 'Optimize', rationale: 'Multiple AWS billing entities (LLC + Inc). Consolidate accounts under Organizations, purchase Savings Plans/RIs, FinOps review.',
    savingsPct: 0.25
  };
  if (/cloudcrossing/.test(n)) return {
    dept: 'IT', desc: 'AWS reseller / cloud MSP',
    rec: 'Optimize', rationale: 'Reseller margin on AWS; negotiate direct EDP with AWS or competitive MSP bid.',
    savingsPct: 0.20
  };
  if (/cloud technology solutions/.test(n)) return {
    dept: 'IT', desc: 'Google Cloud / Workspace reseller',
    rec: 'Optimize', rationale: 'Reseller margin - go direct or competitive bid.',
    savingsPct: 0.15
  };
  if (/microsoft ireland|microsoft /.test(n)) return {
    dept: 'IT', desc: 'Microsoft 365 / Azure',
    rec: 'Optimize', rationale: 'Audit licenses (E3 vs E5), de-provision inactive accounts.',
    savingsPct: 0.20
  };
  if (/google ireland|google /.test(n)) return {
    dept: 'IT', desc: 'Google Workspace / Ads',
    rec: 'Optimize', rationale: 'Right-size Workspace tier; reclaim inactive licenses.',
    savingsPct: 0.15
  };
  if (/adobe/.test(n)) return {
    dept: 'IT', desc: 'Creative Cloud / document suite',
    rec: 'Optimize', rationale: 'Reclaim inactive Creative Cloud seats; convert occasional users to shared device licenses.',
    savingsPct: 0.20
  };
  if (/jetbrains/.test(n)) return {
    dept: 'Engineering', desc: 'Developer IDE licenses',
    rec: 'Optimize', rationale: 'Reclaim unused dev licenses; standardize on All Products Pack with volume discount.',
    savingsPct: 0.15
  };
  if (/atlassian/.test(n)) return {
    dept: 'Engineering', desc: 'Jira / Confluence',
    rec: 'Optimize', rationale: 'Right-size tier; remove inactive users.',
    savingsPct: 0.15
  };
  if (/trello/.test(n)) return {
    dept: 'Engineering', desc: 'Project mgmt (Atlassian)',
    rec: 'Consolidate', rationale: 'Overlap with Jira/Smartsheet/Aha. Consolidate to single PM tool.',
    savingsPct: 0.50
  };
  if (/slack technologies/.test(n)) return {
    dept: 'IT', desc: 'Team messaging (Slack)',
    rec: 'Optimize', rationale: 'Audit guest accounts; rightsize tier.',
    savingsPct: 0.15
  };
  if (/goto technologies/.test(n)) return {
    dept: 'IT', desc: 'Remote support / meetings (GoTo)',
    rec: 'Consolidate', rationale: 'Overlap with Zoom/Teams. Eliminate where possible.',
    savingsPct: 0.50
  };
  if (/apple /.test(n) || /^apple/.test(n)) return {
    dept: 'IT', desc: 'Hardware (Apple - laptops/devices)',
    rec: 'Consolidate', rationale: 'Multiple Apple billing entities (UK/AU/AMER/Distribution). Consolidate procurement under global Apple Business Manager.',
    savingsPct: 0.10
  };
  if (/hp inc/.test(n)) return {
    dept: 'IT', desc: 'Hardware (HP)',
    rec: 'Consolidate', rationale: 'Standardize on single hardware OEM (HP or Apple) to capture volume discount.',
    savingsPct: 0.10
  };
  if (/currys pc world/.test(n)) return {
    dept: 'IT', desc: 'Retail electronics (ad hoc)',
    rec: 'Terminate', rationale: 'Procure via global IT contract, not retail.',
    savingsPct: 0.50
  };
  if (/officeworks/.test(n)) return {
    dept: 'IT', desc: 'Office supplies / electronics (AU)',
    rec: 'Optimize', rationale: 'Channel to approved procurement.',
    savingsPct: 0.20
  };
  if (/it london/.test(n)) return {
    dept: 'IT', desc: 'IT services (London)',
    rec: 'Consolidate', rationale: 'Small IT MSP; fold into global IT support.',
    savingsPct: 0.30
  };
  if (/sniper systems|shree info system|kosmaz/.test(n)) return {
    dept: 'IT', desc: 'India IT systems integrator',
    rec: 'Consolidate', rationale: 'Multiple India IT vendors; consolidate.',
    savingsPct: 0.20
  };
  if (/ncc services/.test(n)) return {
    dept: 'IT', desc: 'Cyber/security services',
    rec: 'Optimize', rationale: 'Renegotiate scope.',
    savingsPct: 0.10
  };
  if (/magazin raunalni|fero-term|illunis|expert-ing|infodata|digitalna produkcija|tau on-line|dnsimple|godaddy|lastpass|solarwinds|uptime robot|epignosis|axosoft|zettanet|advena|trending technology/.test(n)) return {
    dept: 'IT', desc: 'IT tooling / hosting / DNS / monitoring',
    rec: 'Optimize', rationale: 'Long tail IT SaaS; audit usage and consolidate.',
    savingsPct: 0.30
  };
  if (/npm inc/.test(n)) return {
    dept: 'Engineering', desc: 'NPM private registry',
    rec: 'Optimize', rationale: 'Validate team size vs license count.',
    savingsPct: 0.10
  };
  if (/ag grid/.test(n)) return {
    dept: 'Engineering', desc: 'Data grid component license',
    rec: 'Optimize', rationale: 'Validate active developer count.',
    savingsPct: 0.10
  };
  if (/figma/.test(n)) return {
    dept: 'Engineering', desc: 'Design / collaboration tool',
    rec: 'Optimize', rationale: 'Reclaim inactive seats; consolidate viewers.',
    savingsPct: 0.20
  };
  if (/papertrail/.test(n)) return {
    dept: 'Engineering', desc: 'Log management',
    rec: 'Consolidate', rationale: 'Likely overlaps with cloud-native logging.',
    savingsPct: 0.40
  };
  if (/orcola|akton|good game global|crayond digital|bb football scouting|kosmaz/.test(n)) return {
    dept: 'Engineering', desc: 'Contract dev / outsourced engineering',
    rec: 'Optimize', rationale: 'Validate active SoWs; consolidate vendors.',
    savingsPct: 0.20
  };
  if (/ariba inc/.test(n)) return {
    dept: 'Finance', desc: 'Procurement platform (SAP Ariba)',
    rec: 'Optimize', rationale: 'Confirm value vs spend - low-spend instance.',
    savingsPct: 0.30
  };

  // ===== SAAS - SALES / MARKETING =====
  if (/hubspot/.test(n)) return {
    dept: 'Marketing', desc: 'CRM / marketing automation (HubSpot)',
    rec: 'Consolidate', rationale: 'Overlaps with Salesforce. Consolidate to single CRM/marketing automation stack.',
    savingsPct: 0.50
  };
  if (/outreach corporation/.test(n)) return {
    dept: 'Sales', desc: 'Sales engagement platform',
    rec: 'Optimize', rationale: 'Audit licensed reps; rightsize to active users.',
    savingsPct: 0.15
  };
  if (/cognism/.test(n)) return {
    dept: 'Sales', desc: 'B2B prospect data (Cognism)',
    rec: 'Consolidate', rationale: 'Overlap with Lusha/LinkedIn Sales Nav/ZoomInfo - pick one.',
    savingsPct: 0.50
  };
  if (/lusha/.test(n)) return {
    dept: 'Sales', desc: 'B2B contact intelligence',
    rec: 'Consolidate', rationale: 'Overlap with Cognism/LinkedIn Sales Nav.',
    savingsPct: 0.50
  };
  if (/linkedin ireland/.test(n)) return {
    dept: 'Sales', desc: 'LinkedIn Sales Navigator / Ads',
    rec: 'Optimize', rationale: 'Audit Sales Nav seats; consolidate ad spend.',
    savingsPct: 0.15
  };
  if (/uberflip/.test(n)) return {
    dept: 'Marketing', desc: 'Content experience platform',
    rec: 'Terminate', rationale: 'Low-value standalone content hub; replace with native CMS.',
    savingsPct: 0.80
  };
  if (/mightyhive/.test(n)) return {
    dept: 'Marketing', desc: 'Programmatic media agency',
    rec: 'Optimize', rationale: 'Re-bid; consolidate media buying.',
    savingsPct: 0.20
  };
  if (/semrush/.test(n)) return {
    dept: 'Marketing', desc: 'SEO/competitive intel',
    rec: 'Optimize', rationale: 'Reclaim inactive seats.',
    savingsPct: 0.20
  };
  if (/cision pr newswire/.test(n)) return {
    dept: 'Marketing', desc: 'PR distribution / monitoring',
    rec: 'Optimize', rationale: 'Right-size release volume.',
    savingsPct: 0.20
  };
  if (/plus your business/.test(n)) return {
    dept: 'Marketing', desc: 'Local marketing services',
    rec: 'Terminate', rationale: 'Niche local marketing - low strategic value.',
    savingsPct: 0.80
  };
  if (/big frontier|harmonic group|carrington communications|smashing media|time out group/.test(n)) return {
    dept: 'Marketing', desc: 'Marketing / creative / PR agency',
    rec: 'Consolidate', rationale: 'Multiple agencies - consolidate to lead agency-of-record.',
    savingsPct: 0.30
  };
  if (/cult of monday/.test(n)) return {
    dept: 'Marketing', desc: 'Creative agency',
    rec: 'Consolidate', rationale: 'Consolidate to agency-of-record.',
    savingsPct: 0.30
  };
  if (/info edge india|naukri/.test(n)) return {
    dept: 'HR', desc: 'India job board (Naukri)',
    rec: 'Optimize', rationale: 'Right-size posting tier; consolidate with LinkedIn.',
    savingsPct: 0.20
  };
  if (/tmforum|tm forum/.test(n)) return {
    dept: 'Marketing', desc: 'Industry association / events (TM Forum)',
    rec: 'Optimize', rationale: 'Duplicate memberships across entities. Consolidate to single corporate membership.',
    savingsPct: 0.50
  };
  if (/terrapinn/.test(n)) return {
    dept: 'Marketing', desc: 'Industry conference / events',
    rec: 'Optimize', rationale: 'Cap event spend per FY.',
    savingsPct: 0.30
  };
  if (/4imprint|merchandise ltd|pink ribbon shop|vistaprint|prezzee|snappy snaps|kall kwik/.test(n)) return {
    dept: 'Marketing', desc: 'Branded merchandise / print',
    rec: 'Optimize', rationale: 'Consolidate promo merch to single vendor; cap budget.',
    savingsPct: 0.30
  };
  if (/freepik|notino/.test(n)) return {
    dept: 'Marketing', desc: 'Creative stock / digital assets',
    rec: 'Optimize', rationale: 'Audit seat count.',
    savingsPct: 0.20
  };
  if (/interaction design foundation/.test(n)) return {
    dept: 'Engineering', desc: 'Designer training memberships',
    rec: 'Optimize', rationale: 'L&D - consolidate with central training budget.',
    savingsPct: 0.20
  };
  if (/6sense insights/.test(n)) return {
    dept: 'Marketing', desc: 'Account-based marketing platform',
    rec: 'Terminate', rationale: 'Minimal usage at $76 - likely orphaned subscription.',
    savingsPct: 1.00
  };
  if (/event ors|blink events|djs for u|rishi events|puzzle promotion|urbani eventi/.test(n)) return {
    dept: 'Marketing', desc: 'Event production',
    rec: 'Optimize', rationale: 'Event spend - bundle to AOR.',
    savingsPct: 0.30
  };
  if (/lider media/.test(n)) return {
    dept: 'Marketing', desc: 'Croatia media outlet',
    rec: 'Optimize', rationale: 'Re-evaluate PR placement value.',
    savingsPct: 0.30
  };

  // ===== HR / RECRUITING / PAYROLL =====
  if (/hr solution|hrsolution/.test(n)) return {
    dept: 'HR', desc: 'EOR / global payroll provider',
    rec: 'Consolidate', rationale: 'Multiple HR Solution entities (GmbH, AG). Consolidate to single EOR (or Deel/Remote).',
    savingsPct: 0.20
  };
  if (/sage uk/.test(n)) return {
    dept: 'HR', desc: 'Payroll / HRIS (Sage)',
    rec: 'Optimize', rationale: 'Right-size modules; consider modern alternative if multi-country.',
    savingsPct: 0.15
  };
  if (/peakon/.test(n)) return {
    dept: 'HR', desc: 'Employee engagement survey (Peakon)',
    rec: 'Optimize', rationale: 'Validate ROI; renew with multi-year discount.',
    savingsPct: 0.15
  };
  if (/mason frank|technet|cedar recruitment|integrated personnel|accutrainee/.test(n)) return {
    dept: 'HR', desc: 'Recruitment agency / contractor placement',
    rec: 'Consolidate', rationale: 'Multiple agencies - reduce to preferred panel (2-3) with fee caps.',
    savingsPct: 0.25
  };
  if (/australian payroll professionals/.test(n)) return {
    dept: 'HR', desc: 'AU payroll outsourcing',
    rec: 'Consolidate', rationale: 'Fold under global payroll provider.',
    savingsPct: 0.20
  };
  if (/performancepro/.test(n)) return {
    dept: 'HR', desc: 'Performance management software',
    rec: 'Consolidate', rationale: 'Overlap with Peakon / HRIS modules.',
    savingsPct: 0.50
  };
  if (/emerge development|elemental life|united flow|the goodness project|calm achiever|taste of health|my foodiverse|interaction design/.test(n)) return {
    dept: 'HR', desc: 'L&D / wellness training',
    rec: 'Optimize', rationale: 'Consolidate L&D vendors; central budget cap.',
    savingsPct: 0.30
  };
  if (/green commute/.test(n)) return {
    dept: 'HR', desc: 'UK cycle-to-work scheme',
    rec: 'Optimize', rationale: 'Statutory benefit; ensure correct salary-sacrifice handling.',
    savingsPct: 0.05
  };
  if (/pluxee|sodexo svc india|benefit systems|pluxee india/.test(n)) return {
    dept: 'HR', desc: 'Employee meal vouchers / benefits (India/EU)',
    rec: 'Optimize', rationale: 'Validate benefit utilization vs tax efficiency.',
    savingsPct: 0.10
  };
  if (/kryterion/.test(n)) return {
    dept: 'HR', desc: 'Online proctoring / certification',
    rec: 'Optimize', rationale: 'Niche cert testing; validate need.',
    savingsPct: 0.30
  };
  if (/pluralsight/.test(n)) return {
    dept: 'HR', desc: 'Technical training (Pluralsight)',
    rec: 'Optimize', rationale: 'Reclaim inactive seats.',
    savingsPct: 0.20
  };

  // ===== TELECOM =====
  if (/telefonica|telefã³nica/.test(n)) return {
    dept: 'IT', desc: 'Global telecom (Telefonica)',
    rec: 'Consolidate', rationale: 'Multiple telco vendors (Telefonica/BT/T-Mobile/Vodafone/Starhub/Telemach). Consolidate to 1-2 global carriers.',
    savingsPct: 0.20
  };
  if (/hrvatski telekom/.test(n)) return {
    dept: 'IT', desc: 'Croatia telecom carrier',
    rec: 'Consolidate', rationale: 'Local carrier; fold into global telco RFP.',
    savingsPct: 0.15
  };
  if (/british telecommunications|^bt /.test(n)) return {
    dept: 'IT', desc: 'UK telecom (BT)',
    rec: 'Consolidate', rationale: 'Overlap with other carriers - consolidate.',
    savingsPct: 0.20
  };
  if (/t-mobile|telemach|starhub|vodafone/.test(n)) return {
    dept: 'IT', desc: 'Mobile / fixed telecom carrier',
    rec: 'Consolidate', rationale: 'Multi-carrier overlap.',
    savingsPct: 0.20
  };
  if (/new star networks|inet telecoms|avoxi/.test(n)) return {
    dept: 'IT', desc: 'VoIP / managed telecom',
    rec: 'Consolidate', rationale: 'Multiple voice providers - consolidate to single UCaaS.',
    savingsPct: 0.30
  };

  // ===== FACILITIES / UTILITIES / OFFICE OPS =====
  if (/hep elektra/.test(n)) return {
    dept: 'Real Estate', desc: 'Croatia electricity utility',
    rec: 'Optimize', rationale: 'Statutory utility - optimize tariff.',
    savingsPct: 0.05
  };
  if (/raiffeisenbank/.test(n)) return {
    dept: 'Finance', desc: 'Banking fees (Raiffeisen)',
    rec: 'Optimize', rationale: 'Consolidate banking relationships.',
    savingsPct: 0.20
  };
  if (/catering muring|catering ivi|profi bar|sodexo svc|wolt enterprises|spar hrvatska|lunch nutrition|city pantry|pret a manger|m&s simply food|coles|gaucho|tattu|edwardian pastoria|riding house|cleverland winery|trocadero|axil coffee|cupcake|soho kitchen|bakemono|pepe.s italian/.test(n)) return {
    dept: 'Operations', desc: 'Office catering / food & beverage',
    rec: 'Consolidate', rationale: 'Fragmented catering vendors - consolidate to 1-2 per location; cap per-head spend.',
    savingsPct: 0.30
  };
  if (/centar za sigurnost/.test(n)) return {
    dept: 'Real Estate', desc: 'Office security services',
    rec: 'Optimize', rationale: 'Bundle into FM contract.',
    savingsPct: 0.15
  };
  if (/ikea hrvatska/.test(n)) return {
    dept: 'Real Estate', desc: 'Office furniture (IKEA)',
    rec: 'Optimize', rationale: 'One-off; ensure capex policy.',
    savingsPct: 0.10
  };
  if (/london waste|parcelforce|dhl|fedex|gophr|dsv solutions|hahn air|croatia airlines|niva transport|trans-agram|galop-prijevoz|student packers|winmaxi/.test(n)) return {
    dept: 'Operations', desc: 'Logistics / shipping / courier',
    rec: 'Consolidate', rationale: 'Multiple couriers - consolidate to 1-2 global carriers (DHL + local).',
    savingsPct: 0.20
  };
  if (/uk postbox/.test(n)) return {
    dept: 'Operations', desc: 'Virtual mailroom',
    rec: 'Optimize', rationale: 'Validate need; consider digital mail.',
    savingsPct: 0.20
  };
  if (/uber \*eats|uber eats/.test(n)) return {
    dept: 'Operations', desc: 'Food delivery (ad hoc)',
    rec: 'Terminate', rationale: 'Personal-style expense via T&E - enforce policy.',
    savingsPct: 0.80
  };
  if (/the plant man|floom/.test(n)) return {
    dept: 'Real Estate', desc: 'Office plants / florist',
    rec: 'Optimize', rationale: 'Nice-to-have; cap budget.',
    savingsPct: 0.30
  };
  if (/post office ltd/.test(n)) return {
    dept: 'Operations', desc: 'UK postal services',
    rec: 'Optimize', rationale: 'Use franking via consolidated mail.',
    savingsPct: 0.20
  };

  // ===== SAAS - OPS / FINANCE TOOLS =====
  if (/planful/.test(n)) return {
    dept: 'Finance', desc: 'FP&A planning software (Planful)',
    rec: 'Optimize', rationale: 'Audit seat count; validate value vs alternatives.',
    savingsPct: 0.15
  };
  if (/kimble/.test(n)) return {
    dept: 'Finance', desc: 'PSA / services automation (Kimble)',
    rec: 'Optimize', rationale: 'Validate value vs Salesforce-native PSA.',
    savingsPct: 0.20
  };
  if (/ss&c intralinks|intralinks/.test(n)) return {
    dept: 'Finance', desc: 'Virtual data room (Intralinks)',
    rec: 'Optimize', rationale: 'M&A-related; cancel post-close.',
    savingsPct: 0.50
  };
  if (/workato/.test(n)) return {
    dept: 'IT', desc: 'iPaaS / integration (Workato)',
    rec: 'Optimize', rationale: 'Validate recipe usage and active connectors.',
    savingsPct: 0.20
  };
  if (/smartsheet/.test(n)) return {
    dept: 'Operations', desc: 'Spreadsheet/PM SaaS',
    rec: 'Consolidate', rationale: 'Overlap with Jira/Trello/Aha.',
    savingsPct: 0.50
  };
  if (/aha! labs/.test(n)) return {
    dept: 'Engineering', desc: 'Product roadmapping (Aha!)',
    rec: 'Consolidate', rationale: 'Overlap with Jira/Productboard.',
    savingsPct: 0.30
  };
  if (/visalogic/.test(n)) return {
    dept: 'HR', desc: 'Immigration / visa services',
    rec: 'Optimize', rationale: 'Per-case spend; renegotiate fee schedule.',
    savingsPct: 0.10
  };
  if (/docusign/.test(n)) return {
    dept: 'G&A', desc: 'E-signature (DocuSign)',
    rec: 'Optimize', rationale: 'Reclaim inactive senders.',
    savingsPct: 0.20
  };
  if (/zapier/.test(n)) return {
    dept: 'IT', desc: 'No-code automation (Zapier)',
    rec: 'Optimize', rationale: 'Audit zap volume vs plan.',
    savingsPct: 0.20
  };
  if (/formswift|fastspring|yoxel|streamlinereforms/.test(n)) return {
    dept: 'IT', desc: 'Niche SaaS - forms / billing',
    rec: 'Terminate', rationale: 'Low-value SaaS - cancel if not actively used.',
    savingsPct: 0.80
  };

  // ===== HOTELS / RESTAURANTS / EVENTS (T&E) =====
  if (/hotel|resort|tower co|radisson|hilton|edwardian|grt hotels|inter continental|chamiers|p s recreation|friends sports|chamiers recreation|cycle gap|magic mountain|riding house|gaucho|tattu|cleverland winery|trocadero|axil coffee|cupcake|soho kitchen|bakemono|pepe.s|maniax|stillmark|del posto|inicijativa centar|hotel laguna|hotel zonar|obiteljski hoteli|marvie hotel|garden city|tiganda|fortis trade|till trade|harissa|pan-pek|istra wine|brodomerkur|sport vision|spar hrvatska|farmacia|specijalisticka ordinacija|ustanova za medicinu|ustanova za zdravstvenu|garaå¾a firule|golubica parking|arena center|vivat fina|oakberry|obrt za ugostiteljstvo|catering|kat.s kitchen|the cook kitchen|notino|paint.{1,8}wine|paint & fun|sportkart|escape art|new block|cayman islands|pmi global operations|nastavni zavod|grad split|grad zagreb|zagrebaä|sveuäi|studentski centar|chamiers|grt hotels|president hotel|chennai mahabalipuram|puducherry/.test(n)) return {
    dept: 'G&A', desc: 'Travel / hospitality / employee event',
    rec: 'Optimize', rationale: 'Channel through Navan with policy enforcement; cap discretionary venue spend.',
    savingsPct: 0.30
  };
  if (/inside edge novated/.test(n)) return {
    dept: 'HR', desc: 'AU novated lease admin',
    rec: 'Optimize', rationale: 'Benefit admin - low value, audit fee.',
    savingsPct: 0.10
  };

  // ===== ETC LONG TAIL - default heuristic =====
  if (/d\.o\.o\.|j\.d\.o\.o\.|d\.d\./.test(n)) return {
    dept: 'Operations', desc: 'Croatia local services vendor',
    rec: 'Optimize', rationale: 'Local long-tail vendor - validate ongoing need.',
    savingsPct: 0.30
  };
  if (/d.o.o|j.d.o.o|d.d/.test(n)) return {
    dept: 'Operations', desc: 'Croatia local services vendor',
    rec: 'Optimize', rationale: 'Local long-tail vendor - validate ongoing need.',
    savingsPct: 0.30
  };
  if (/(blank)|^john smith$|^susan lee$|^george anchor$|^ansar madovic$|^stipe piric$|^fabiola/.test(n)) return {
    dept: 'Other', desc: 'Individual contractor / blank',
    rec: 'Optimize', rationale: 'Validate contractor classification & active SOW.',
    savingsPct: 0.20
  };
  if (/cayman islands government|australian taxation office|ico$/.test(n)) return {
    dept: 'G&A', desc: 'Regulatory / government fees',
    rec: 'Optimize', rationale: 'Statutory - minimal optimization possible.',
    savingsPct: 0
  };
  if (/dun & bradstreet/.test(n)) return {
    dept: 'Finance', desc: 'Business data (D&B)',
    rec: 'Optimize', rationale: 'Validate use; renegotiate.',
    savingsPct: 0.20
  };
  if (/click send/.test(n)) return {
    dept: 'IT', desc: 'SMS gateway (ClickSend)',
    rec: 'Optimize', rationale: 'Low spend; validate use.',
    savingsPct: 0.10
  };
  if (/pixsy/.test(n)) return {
    dept: 'G&A', desc: 'Image rights monitoring',
    rec: 'Terminate', rationale: 'Niche service - low ROI.',
    savingsPct: 0.80
  };
  if (/bureau veritas/.test(n)) return {
    dept: 'Operations', desc: 'Inspection / certification',
    rec: 'Optimize', rationale: 'Validate certification scope.',
    savingsPct: 0.15
  };
  if (/regency hampers/.test(n)) return {
    dept: 'HR', desc: 'Employee gifting',
    rec: 'Optimize', rationale: 'Cap gifting budget.',
    savingsPct: 0.30
  };
  if (/big frontier/.test(n)) return {
    dept: 'Marketing', desc: 'Creative agency',
    rec: 'Consolidate', rationale: 'Agency consolidation.',
    savingsPct: 0.30
  };
  if (/bella operation/.test(n)) return {
    dept: 'Operations', desc: 'Operations service vendor',
    rec: 'Optimize', rationale: 'Validate scope.',
    savingsPct: 0.20
  };
  if (/blitz - cinestar/.test(n)) return {
    dept: 'Marketing', desc: 'Cinema advertising / events',
    rec: 'Optimize', rationale: 'Validate ROI.',
    savingsPct: 0.30
  };
  if (/lajnap/.test(n)) return {
    dept: 'HR', desc: 'Entertainment booking (Croatia)',
    rec: 'Optimize', rationale: 'Discretionary - cap.',
    savingsPct: 0.50
  };
  if (/n s shastri/.test(n)) return {
    dept: 'Finance', desc: 'India local accountancy',
    rec: 'Consolidate', rationale: 'Fold into global finance.',
    savingsPct: 0.20
  };
  if (/^entrio/.test(n)) return {
    dept: 'Marketing', desc: 'Ticketing platform',
    rec: 'Optimize', rationale: 'Event ticketing - validate need.',
    savingsPct: 0.30
  };
  if (/etm concessions/.test(n)) return {
    dept: 'G&A', desc: 'UK event/hospitality',
    rec: 'Optimize', rationale: 'Discretionary spend.',
    savingsPct: 0.30
  };
  if (/pingo|nefron|mosaic concept|bijeli pijesak|ramiro|aquila remete|rhea|orcola|akton|mesa verde|grafo-jan|oladi|monile|smart group services|good game global|teb poslovno|xenon savjetovanje|veniture|obrt sjaj|obrt za poslovne|orcola/.test(n)) return {
    dept: 'Operations', desc: 'Croatia long-tail vendor',
    rec: 'Optimize', rationale: 'Validate active engagement.',
    savingsPct: 0.30
  };
  if (/lancefield bus service/.test(n)) return {
    dept: 'Operations', desc: 'Transport',
    rec: 'Optimize', rationale: 'Event transport - cap.',
    savingsPct: 0.30
  };
  if (/ekupi|sport vision|spar hrvatska|notino|pepco/.test(n)) return {
    dept: 'Operations', desc: 'Croatia retail (ad hoc)',
    rec: 'Optimize', rationale: 'Channel through approved procurement.',
    savingsPct: 0.20
  };
  if (/treci posao/.test(n)) return {
    dept: 'HR', desc: 'Croatia recruitment / training',
    rec: 'Optimize', rationale: 'Local recruitment - consolidate.',
    savingsPct: 0.25
  };
  if (/super odrediå¡te|hrvatski nezavisnici|adamma info|trending technology|infodata|tau on-line/.test(n)) return {
    dept: 'IT', desc: 'Local IT/data services',
    rec: 'Optimize', rationale: 'Long-tail IT.',
    savingsPct: 0.25
  };
  if (/computershare/.test(n)) return {
    dept: 'Finance', desc: 'Share registry / equity admin',
    rec: 'Optimize', rationale: 'Validate ongoing need.',
    savingsPct: 0.15
  };
  if (/the guardian/.test(n)) return {
    dept: 'Marketing', desc: 'Media subscription / advertising',
    rec: 'Optimize', rationale: 'Validate readership / ad value.',
    savingsPct: 0.30
  };
  if (/doctor anywhere/.test(n)) return {
    dept: 'HR', desc: 'Telehealth benefit (SG)',
    rec: 'Optimize', rationale: 'Validate utilization.',
    savingsPct: 0.20
  };
  if (/inside edge/.test(n)) return {
    dept: 'HR', desc: 'AU novated lease',
    rec: 'Optimize', rationale: 'Benefit admin fee.',
    savingsPct: 0.10
  };
  if (/blink events/.test(n)) return {
    dept: 'Marketing', desc: 'Events agency',
    rec: 'Optimize', rationale: 'Consolidate to AOR.',
    savingsPct: 0.30
  };
  if (/dhl|fedex/.test(n)) return {
    dept: 'Operations', desc: 'Global courier',
    rec: 'Consolidate', rationale: 'Single global courier contract.',
    savingsPct: 0.15
  };
  if (/cici prudential|prudential/.test(n)) return {
    dept: 'HR', desc: 'India life insurance',
    rec: 'Consolidate', rationale: 'India insurance bundling.',
    savingsPct: 0.15
  };

  // Default
  return {
    dept: 'Other', desc: 'Uncategorized / low-value long-tail vendor',
    rec: 'Optimize',
    rationale: 'Long-tail vendor; validate ongoing need and consolidate.',
    savingsPct: 0.30
  };
}

// ===== Apply classification, detect duplicates =====
const seenNames = new Map();
for (const v of vendors) {
  const c = classify(v.name);
  v.department = c.dept;
  v.description = c.desc;
  v.recommendation = c.rec;
  v.rationale = c.rationale;
  v.estimatedAnnualSavings = Math.round(v.spend * c.savingsPct);

  // Normalize for dup detection
  const norm = v.name.toLowerCase()
    .replace(/[.,'"`]/g, '')
    .replace(/\b(inc|llc|ltd|limited|corporation|corp|gmbh|pty|llp|plc|sa|ag|spa|d\.?o\.?o|j\.?d\.?o\.?o|d\.?d)\b/g, '')
    .replace(/\s+/g, ' ').trim();
  // First word as cluster
  const first = norm.split(' ')[0];
  if (!seenNames.has(first)) seenNames.set(first, []);
  seenNames.get(first).push(v.name);
}

// Duplicate clusters (>=2 with same first word)
const duplicates = [];
for (const [k, arr] of seenNames) {
  if (arr.length >= 2 && k.length > 3) duplicates.push({ key: k, vendors: arr });
}

// ===== Totals =====
const totalSpend = vendors.reduce((s, v) => s + v.spend, 0);
const totalSavings = vendors.reduce((s, v) => s + v.estimatedAnnualSavings, 0);

const byDept = {};
const byRec = {};
for (const v of vendors) {
  byDept[v.department] = (byDept[v.department] || 0) + v.spend;
  byRec[v.recommendation] = (byRec[v.recommendation] || 0) + v.spend;
}

// ===== Write vendor-analysis.json =====
const vendorAnalysis = {
  meta: {
    vendorCount: vendors.length,
    totalAnnualSpendUSD: Math.round(totalSpend),
    totalEstimatedAnnualSavingsUSD: Math.round(totalSavings),
    savingsAsPercentOfSpend: +((totalSavings / totalSpend) * 100).toFixed(1),
    spendByDepartment: Object.fromEntries(
      Object.entries(byDept).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)])
    ),
    spendByRecommendation: Object.fromEntries(
      Object.entries(byRec).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)])
    ),
    duplicateClusters: duplicates.filter(d => d.vendors.length >= 2).slice(0, 50)
  },
  vendors: vendors.map(v => ({
    vendorName: v.name,
    annualSpendUSD: v.spend,
    department: v.department,
    description: v.description,
    recommendation: v.recommendation,
    rationale: v.rationale,
    estimatedAnnualSavingsUSD: v.estimatedAnnualSavings
  }))
};

fs.writeFileSync(path.join(ROOT, 'vendor-analysis.json'), JSON.stringify(vendorAnalysis, null, 2));

// ===== Top 3 Opportunities =====
// Compute by category groups
function groupSavings(test) {
  const matches = vendors.filter(v => test(v));
  return {
    vendors: matches,
    spend: matches.reduce((s, v) => s + v.spend, 0),
    savings: matches.reduce((s, v) => s + v.estimatedAnnualSavings, 0)
  };
}

const realEstateGroup = groupSavings(v => v.department === 'Real Estate' || /wework|tog |zagrebtower|innovent|common desk|gpt space|weking|veniture|jll|cbre|safestore|office move|poles ltd/i.test(v.name));
const insuranceGroup = groupSavings(v => /aetna|bupa|cigna|allianz|jensten|care health|icici lombard|cici prudential|agram|mercer|clime india/i.test(v.name));
const profServicesGroup = groupSavings(v => /bdo|rsm|grant thornton|pricewaterhouse|crowe horwath|houlihan|vector capital|4i advisory|4i management|eurofast|taxstudio|granttree|collards|mcburney|kilgannon|westbrook|pinnacle|intertrust|acclime|orionw|capitol services/i.test(v.name));
const cloudItGroup = groupSavings(v => /amazon web|cloudcrossing|cloud technology solutions|microsoft|google ireland|adobe|salesforce/i.test(v.name));
const saasOverlap = groupSavings(v => /hubspot|cognism|lusha|outreach|smartsheet|trello|aha!|uberflip|formswift|fastspring|yoxel|6sense/i.test(v.name));

const top3 = [
  {
    rank: 1,
    title: 'Consolidate Salesforce + Cloud Stack (FinOps + License Audit)',
    description: 'Salesforce alone is $3.1M (the single largest line item). Combined with AWS (split across two billing entities), Cloudcrossing reseller margin, Microsoft, Google Workspace, and Adobe, the consolidated cloud & top-SaaS footprint exceeds $3.5M. Renegotiate Salesforce enterprise agreement at renewal (audit unused seats, downgrade non-power users from EE to PE, eliminate duplicate clouds), consolidate AWS billing under a single Organization with EDP + Savings Plans, eliminate Cloudcrossing reseller margin by going direct or rebidding, and reclaim inactive M365/Workspace/Adobe seats.',
    affectedVendors: [
      'Salesforce Uk Ltd-Uk', 'Amazon Web Services Llc', 'Amazon Web Services Inc.',
      'Cloudcrossing Bvba', 'Cloud Technology Solutions Ltd', 'Microsoft Ireland Operations Limited',
      'Google Ireland Limited', 'Adobe Systems Software', 'HubSpot Ireland Limited'
    ],
    estimatedAnnualSavingsUSD: Math.round(cloudItGroup.savings + saasOverlap.savings),
    implementationTimeline: '6-9 months (aligned to Salesforce renewal cycle); AWS EDP & license audit can begin in 30 days'
  },
  {
    rank: 2,
    title: 'Rationalize Real Estate & Flex-Office Footprint',
    description: 'Real estate is the second-largest category, dominated by overlapping flex-office providers (WeWork SG, TOG UK, GPT Space, Innovent India, Common Desk, Work Easy Space, Weking, Veniture) plus the Zagrebtower HQ lease and JLL/CBRE. Post-acquisition, designate a single global FM/flex partner, rightsize by post-hybrid utilization (typical 30-50% reduction in flex spend), and renegotiate the HQ lease at next break clause.',
    affectedVendors: [
      'Tog Uk Properties Limited', 'Zagrebtower D.O.O.', 'Innovent Spaces Private Limited',
      'Weking D.O.O.', 'Gpt Space & Co', 'Wework Singapore Pte. Ltd.',
      'Work Easy Space Solutions Private Limited', 'Common Desk, Llc', 'Cbre Limited',
      'Jones Lang Lasalle (Nsw) Pty Ltd', 'Veniture D.O.O.'
    ],
    estimatedAnnualSavingsUSD: Math.round(realEstateGroup.savings),
    implementationTimeline: '6-12 months (driven by lease break dates); flex office can be rationalized in 60-90 days'
  },
  {
    rank: 3,
    title: 'Consolidate Professional Services, Insurance & Legal Panels',
    description: 'Three fragmented categories with classic consolidation upside: (a) audit/tax/advisory spread across BDO, RSM, Grant Thornton, PwC, Crowe, Eurofast, 4i, Houlihan Lokey - consolidate to 1-2 firms via RFP; (b) health/life/workers comp insurance spread across Aetna, Bupa (x2), Cigna, Allianz (x2), Jensten, Care Health, ICICI, Mercer - re-broker to 1-2 carriers globally; (c) 15+ external law firms - establish a preferred panel of 2-3 firms with capped rates and DocuSign-native workflow.',
    affectedVendors: [
      'Bdo Llp', 'Rsm Uk Corporate Finance Llp', 'Grant Thornton', 'Pricewaterhousecoopers Llp', 'Crowe Horwath Revizija D.O.O.',
      'Aetna Life And Casualty Ltd', 'Bupa- Supplier', 'Bupa Australia', 'Cigna Sg', 'Allianz Australia Workers\' Compensation (Victoria) Limited', 'Allianz Wa',
      'Jensten Insurance Brokers', 'Care Health Insurance Company Limited', 'Icici Lombard Gic Ltd', 'Mercer Limited',
      'Bisley Law Ltd', 'Pinsent Masons Mpillay Llp', 'Curzon Green Solicitors', 'Thomas Mansfield Solicitors Limited'
    ],
    estimatedAnnualSavingsUSD: Math.round(profServicesGroup.savings + insuranceGroup.savings),
    implementationTimeline: '3-6 months (audit RFP at FY-end; broker RFP within 60 days; legal panel within 90 days)'
  }
];

fs.writeFileSync(path.join(ROOT, 'top-3-opportunities.json'), JSON.stringify({
  meta: {
    totalEstimatedSavingsUSD: top3.reduce((s, t) => s + t.estimatedAnnualSavingsUSD, 0),
    asPercentOfTotalSpend: +((top3.reduce((s, t) => s + t.estimatedAnnualSavingsUSD, 0) / totalSpend) * 100).toFixed(1)
  },
  opportunities: top3
}, null, 2));

// ===== Summary stats for memo =====
const top10 = [...vendors].sort((a, b) => b.spend - a.spend).slice(0, 10);
fs.writeFileSync(path.join(ROOT, '_stats.json'), JSON.stringify({
  totalSpend, totalSavings,
  byDept, byRec,
  top10: top10.map(v => ({ name: v.name, spend: v.spend, dept: v.department, rec: v.recommendation })),
  realEstateGroup: { spend: realEstateGroup.spend, savings: realEstateGroup.savings, count: realEstateGroup.vendors.length },
  insuranceGroup: { spend: insuranceGroup.spend, savings: insuranceGroup.savings, count: insuranceGroup.vendors.length },
  profServicesGroup: { spend: profServicesGroup.spend, savings: profServicesGroup.savings, count: profServicesGroup.vendors.length },
  cloudItGroup: { spend: cloudItGroup.spend, savings: cloudItGroup.savings, count: cloudItGroup.vendors.length },
  duplicates: duplicates.filter(d => d.vendors.length >= 2)
}, null, 2));

console.log('Vendors:', vendors.length);
console.log('Total spend USD:', Math.round(totalSpend).toLocaleString());
console.log('Total savings USD:', Math.round(totalSavings).toLocaleString());
console.log('Savings %:', ((totalSavings / totalSpend) * 100).toFixed(1));
console.log('By dept:', byDept);
console.log('By rec:', byRec);
console.log('Top 10:', top10.map(v => v.name + ' $' + v.spend.toLocaleString()));
console.log('Duplicate clusters:', duplicates.filter(d => d.vendors.length >= 2).length);
