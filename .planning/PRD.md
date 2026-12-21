# MrBuck · Product requirements

**Release** Singapore balanced MVP · **Audience** People who want to start budgeting but struggle to reconcile multiple accounts or decide what to save.

## Product promise

After reviewing a month of transactions, a beginner can tell how much of their plan remains, see what may be missing and decide which goals to prioritise. All financial processing stays on their devices.

## Essential journeys

### 1. Start privately

The first screen explains local storage, model size and the backup responsibility in plain language. Check compatibility before asking for sensitive information. Guide the primary user through a passphrase, recovery key confirmation, optional biometric unlock, backup reminders and a verified local model test. Offer a separate path for pairing an existing vault. Never ask a returning user to clear a vault to fix a missing model.

Ask progressively about income, commitments and goals. A user may skip every financial question. With insufficient information, offer statement import or estimated income and show which facts are missing. Avoid a fabricated budget. Let users review each suggested prefill and edit their profile later.

### 2. Review the month

Choose an account or add one. Import a file locally, resolve passwords in memory, inspect date coverage, verify debit and credit totals, then filter for uncertain rows. Show source text, proposed classification and reason side by side. Allow corrections, splits, one-time exceptions, alias changes and exclusions. Preview how many rows will be added, matched or skipped. Cancel leaves financial records and learned rules unchanged.

A $1,000 transfer between personal accounts, $500 card repayment and $80 purchase should produce exactly $80 of expense and no income. A second identical import changes neither figure. Two genuine identical purchases can still be retained.

### 3. Plan with changing income

Present a proposed baseline, recurring commitments, flexible spending and goal allocations. Show why the baseline was chosen and how much history supports it. For a pilot, compare a user estimate with the lower quartile of complete recurring-income months when at least three exist. Use the median of the lower half, excluding the central value for odd counts. Incomplete months and exceptional windfalls must not silently lower or inflate the baseline. This formula is a proposed policy to validate.

Reassess on approved imports and profile changes. Summarise material differences, ask before applying them and preserve the previous plan. Suppress repeat prompts when the inputs have not changed.

### 4. Decide what to spend

Display remaining flexible budget, upcoming commitments, data freshness and goal progress. For example, a $4,000 baseline less $1,600 planned commitments, $800 goal contributions and $600 confirmed flexible spending leaves $1,000 of plan headroom. Count each commitment once. Show this as a planning figure. If balances are missing, avoid claiming the user has that much cash. Show a shortfall explicitly.

Allow quick entry, editing, widget reordering and a separate budget review with inflow and outflow details. An incomplete-account banner offers import, confirm records, confirm no activity and remind later. Mark estimated outputs provisional until the user reviews gaps.

### 5. Compare goals and close the month

Reserve manual overrides first. Show infeasibility if reservations exceed available funds. Compare the remaining affordable contributions with what each deadline requires. Preview priority, allocation or date changes across every affected goal, with amounts, projected dates and shortfalls. Discard restores the exact prior state.

At month end, ask the user to verify each account. Show rollover by category before reallocating anything. If dining has $100 remaining, transport has $50 remaining and shopping is $80 over, the net difference is $70. If dining rolls over its $100, only $50 remains to cover the $80 shortfall. Show the remaining $30 gap. Never spend a rolled balance twice.

### 6. Change devices

Scan once, verify both devices and wait for an authenticated direct transfer. Show last successful sync and unresolved changes. A desktop user can review the transferred plan immediately without a model. AI actions offer installation on demand. If direct sync fails, explain why and offer encrypted export and import. State clearly when the other device needs to be open and unlocked.

## Visual identity

MrBuck’s mark is a friendly young buck with a rounded face, simple branching antlers and a floating oval halo carrying a single dollar sign. Use a modern flat 2D silhouette, restrained expression and few interior details. Keep the halo separate from the antlers. Test legibility at 32, 64 and 192 pixels. Use the mascot for welcome and positive milestones. Keep it out of dense transaction tables and sensitive shortfall messages. Artwork follows implementation approval.

| Proposed colour | Role |
|---|---|
| #0A1931 | Primary type, figures and dark outlines |
| #1A3D63 | Primary buttons, active navigation and buck silhouette |
| #4A7FA7 | Secondary graphics and larger visual accents |
| #B3CFE5 | Selected surfaces, illustration details and chart fills |
| #F6FAFD | Main background and light button text |

Use generous spacing, aligned currency figures and one prominent next action per view. Reserve brighter accents for budget review and cash-flow charts. Suggested editable starting colours are transport yellow #FFD65A, food pink #FFA6C9, health mint #87DFB8 and shopping lilac #C6B5FF. Preserve category identity in both inflow and outflow views. Use signs and labels for direction. Let users preview, reset and reuse colours. Add outlines or separate labels if a custom colour blends into the background.

Calculated contrast against #F6FAFD is 16.73 to 1 for #0A1931, 10.58 to 1 for #1A3D63 and 4.10 to 1 for #4A7FA7. Reserve the mid-blue for accents. Target at least 4.5 to 1 for ordinary text and 3 to 1 for meaningful graphical boundaries.

## Proposed product validation

In a consented study with 10 beginners and synthetic statements, at least 8 should complete a reviewed import and approve a budget without assistance within 10 minutes after model setup. At least 9 should identify provisional data correctly. At least 8 should explain the effect of changing a goal. Compare corrections on a second month with repeated merchants. Target at least 30% fewer manual classifications without reduced accuracy. Measure setup separately. Collect no in-app financial telemetry.

See [requirements](REQUIREMENTS.md) for scope, [architecture](ARCHITECTURE.md) for trust boundaries and [roadmap](ROADMAP.md) for release tests.
