# Product evidence and scope

| User job | Essential behaviour | Product differentiator | Deferred |
|---|---|---|---|
| Start privately | Unlock, recover, back up and restore | Local model tested before primary onboarding | Native integration |
| Build a reliable ledger | Manual edits, previews and totals | Correction-aware classification and transfer matching | OCR, receipts, notifications |
| Plan with imperfect information | Editable profile, commitments, budget | Conservative income scenarios and visible uncertainty | Debt, CPF, investments, emergency funds |
| Decide between goals | Targets and contributions | Reversible cross-goal simulation | Net worth and advanced analytics |
| Close a month | Category balances and coverage | Approval of proposed changes with per-account evidence | Conversational assistant |
| Switch devices | Encrypted file portability | Direct paired sync and instant access after transfer without model download | Other markets |

## Evidence boundary

[DBS eDocuments](https://www.dbs.com.sg/personal/digital-banking/edocuments), [OCBC electronic documents](https://www.ocbc.com/personal-banking/digital-banking/documents.page) and [UOB eStatements](https://www.uob.com.sg/personal/digital-banking/pib/estatement.page) establish realistic statement sources. They do not establish stable schemas, MCC availability, working password variants or CSV and XLSX exports for each consumer product. Never infer consumer coverage from business banking pages.

For each bank family, test deposit and card statements separately. Record institution, product, source channel, layout revision, encryption, period, currency, expected row count and control totals. Distinguish fixture-verified, assisted-only and unsupported combinations in the UI. Use synthetic development data. Confirm layout fidelity against consented, locally redacted examples before claiming support. Keep personal originals outside version control and online tools.

The universal importer needs a safe failure state. Map date, description, signed amount or debit/credit, account and currency. Reject ambiguous dates and signs pending clarification. Identify multi-account PDFs, carry-forward balances, repeated headers and credits on card statements. Never book opening balances as income. Scanned pages need an explicit unsupported notice.
