# Methodology — Vendor Spend Analysis

**Author:** VP of Operations (acquisition diligence)
**Date:** 2026-05-25
**Source data:** Google Sheet (Vendor Name, Department, Last 12 months Cost (USD), Description, Suggestion) — 385 vendor rows, ~$7.9M annualized spend.

---

## 1. Data analysis method

1. **Ingest.** Exported the source Google Sheet as CSV (`vendors_raw.csv`, 385 rows + 1 header).
2. **Parse.** Wrote a Node.js parser (`build.js`) that handles quoted fields and currency strings. Stripped `$` and `,` from the cost column to produce a numeric `annualSpendUSD`.
3. **Classify.** Each vendor passes through a rules engine that pattern-matches the vendor name against ~60 named buckets (Salesforce, AWS, BDO, WeWork, Aetna, etc.) and falls back to a long-tail heuristic for unknown vendors. The engine returns:
   - `department` (one of the 11 canonical buckets)
   - `description` (one-line plain-English explanation of what the vendor does)
   - `recommendation` (Terminate / Consolidate / Optimize)
   - `rationale` (why)
   - `savingsPct` (a deliberately conservative % applied to annual spend)
4. **Aggregate.** Rolled up totals by department, recommendation, and consolidation theme. Detected duplicate vendor clusters (same first-word stem after stripping legal suffixes).
5. **Output.** Generated four artefacts: `vendor-analysis.json`, `top-3-opportunities.json`, `methodology.md`, `executive-memo.md`.

## 2. Categorization logic

### Departments

| Department    | Includes                                                                                                       |
|---------------|----------------------------------------------------------------------------------------------------------------|
| Sales         | CRM (Salesforce), sales engagement (Outreach), prospect data (Cognism, Lusha, LinkedIn Sales Nav)              |
| Marketing     | HubSpot, MightyHive, agencies, PR, events, branded merch, industry memberships (TM Forum)                      |
| Engineering   | IDE/dev tools (JetBrains, Atlassian, Figma, npm, Aha!), contract dev shops                                     |
| IT            | Cloud (AWS, Azure, GCP), Microsoft, Google Workspace, Adobe, telecom, hardware (Apple/HP), helpdesk SaaS       |
| Finance       | Audit/tax/advisory (BDO, RSM, PwC, Grant Thornton), FP&A (Planful), corp-sec (Intertrust, Acclime), banking    |
| HR            | EOR/payroll (HR Solution, Sage), benefits (Aetna, Bupa, Cigna, Allianz), recruitment, L&D, engagement (Peakon) |
| G&A           | Travel (Navan), external legal panel, e-signature (DocuSign), corporate hospitality                            |
| Real Estate   | Office leases (Zagrebtower), flex/coworking (WeWork, TOG, GPT Space, Innovent), FM brokers (JLL, CBRE)         |
| Operations    | Catering, courier (DHL, FedEx, Parcelforce), facilities long-tail                                              |
| Other         | Individuals / blank / unclassified                                                                             |

### Recommendation rubric

- **Terminate** — duplicate functionality, orphaned subscription, very low usage, or low-ROI nice-to-haves. Assumes 80-100% recoverable.
- **Consolidate** — vendor sits inside a category with 2+ overlapping suppliers (e.g., multiple flex-office providers, multiple audit firms, multiple insurance carriers). Savings come from carrier/firm rationalization plus volume leverage. Assumes 15-30% recoverable.
- **Optimize** — strategic vendor with sticky usage. Savings come from license rightsizing, tier downgrades, EDPs/Savings Plans, multi-year discounts, or renegotiation at renewal. Assumes 10-25% recoverable.

### Savings percentages (deliberately conservative)

| Lever                                | Typical % |
|--------------------------------------|-----------|
| Reclaim inactive SaaS seats          | 15-20%    |
| Cloud FinOps (RIs, Savings Plans)    | 20-25%    |
| Audit/tax firm consolidation (RFP)   | 20-25%    |
| Health insurance broker re-marketing | 15-20%    |
| Flex-office rationalization          | 25-30%    |
| Legal panel consolidation            | 20%       |
| Terminate orphan SaaS                | 80-100%   |

Where the same vendor appears in multiple consolidation themes, the savings are not double-counted at the vendor level (each line carries a single `estimatedAnnualSavingsUSD`). The Top-3 opportunities document aggregates across vendor lines and is the authoritative dollar figure.

## 3. Quality checks performed

1. **Row count.** 385 data rows ingested; one row is the literal string `(Blank)` (treated as "Other / unclassified"). Total post-parse = 386 records (matches expected ~400 cap).
2. **Spend total.** $7,887,359 — sanity-checked against top 10 (~$4.8M, ~61% of total) which is consistent with a long-tail vendor base.
3. **Duplicate detection.** A naive first-word + legal-suffix-stripped stem produces 14 duplicate clusters. The material ones for diligence:
   - **Navan / Tripactions** — billed via two entities ($357,984 + $57,929 = $415,913). Same vendor.
   - **Amazon Web Services** — `Llc` + `Inc.` + `(Aus)` ($106,399 + $5,153 + $233). Same vendor, three billing entities.
   - **Apple** — Retail UK + Pty (AU) + Distribution International + AMER. Same OEM, four entities.
   - **Bupa** — `Bupa- Supplier` + `Bupa Australia`. Same carrier.
   - **Allianz** — Workers Comp Victoria + Allianz WA. Same carrier.
   - **Acclime** — Corporate Services + USA. Same provider.
   - **HR Solution International** — GmbH + AG. Same provider, two legal entities.
   - **TM Forum** — `Tmforum` + `Tm Forum`. Same membership, two SKUs.
4. **Cross-check savings calc.** Per-vendor savings sum to $1,803,088 (22.9% of total spend). Sense-checked against the Top-3 thematic rollup: Cloud/IT ($709k) + Real Estate ($281k) + Prof Services + Insurance ($270k) = ~$1.26M from the three named plays alone, with the balance ($540k) coming from the long-tail Optimize/Terminate actions across the remaining ~360 vendors. Plausible.
5. **Department coverage.** Every vendor receives a department; no nulls. Sales is dominated by Salesforce ($3.1M, 41% of spend on a single vendor); Real Estate, Finance, HR, IT each sit in the $0.7M-$1.0M band.
6. **Encoding artefacts.** The source CSV contains mojibake on several Croatian vendor names (`SveuäIliå¡Te`, `Garaå¾A Firule`). Names were preserved as-is and routed to the long-tail Croatia bucket; this does not affect dollar totals.

## 4. Assumptions made

1. **"Annual spend" = last 12 months.** No seasonality adjustment.
2. **No allocation of cost centres to departments.** The source sheet has the Department column blank for every row. All department assignments are *derived* from vendor identity, not from the company's actual GL coding. A finance lead should validate before publishing.
3. **Spend is taken at face value.** No FX normalization (all values arrive in USD per the column header). No deduplication of multi-entity bills (e.g., AWS Inc + AWS LLC are kept as separate lines so the audit trail is preserved; the duplicate cluster list flags them).
4. **Salesforce optimization assumes the EA is up for renewal within 12 months.** If the renewal is >12 months out, the 20% savings is unrealizable in year one.
5. **Houlihan Lokey, Vector Capital, Intralinks, Office Move** treated as transaction-related and assumed to drop off post-close (50%+ run-rate reduction).
6. **Real estate savings assume hybrid utilization <50%.** If office attendance is high, the flex-office rationalization upside falls.
7. **Long-tail Croatia vendors** (38 hits on `D.O.O.` / `J.D.O.O.` / `D.D.`) are bucketed to Operations with a generic 30% optimize savings. Individually these are <$5k; collectively they are <3% of spend.
8. **No risk-adjusted NPV.** All savings are annualized run-rate.

## 5. Files produced

| File                       | Purpose                                                            |
|----------------------------|--------------------------------------------------------------------|
| `vendor-analysis.json`     | Full 386-row analysis, paste-ready for the back sheet              |
| `top-3-opportunities.json` | Three flagship consolidation plays with affected vendors & timing  |
| `methodology.md`           | This document                                                      |
| `executive-memo.md`        | 1-page CEO/CFO memo                                                |
| `build.js`                 | Reproducible build (re-run with `node build.js`)                   |
| `vendors_raw.csv`          | Source CSV exported from the Google Sheet                          |
