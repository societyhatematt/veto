# Veto design audit

Date: 1 January 2027  
Surfaces: landing, verdict receipt, vault dashboard, new-vault flow  
Viewports: desktop and 375px  
Method: Impeccable critique (design review + detector/browser evidence) and Impeccable audit, then Hallmark, Emil Kowalski, Taste, and GSAP skill constraints. Brand, honesty rules, contracts, and API behavior stay fixed.

This file records what the audit found **before** the design pass. The later section records what changed.

## Critique

Reviewed in two independent passes: a design-director review of source and rendered pages, then a detector and browser scan that did not see the design review.

### The short version

The first screen already belongs to Veto: raised-hand mark, FOMO in signal red, SAMPLE card, REFUSED stamp. After that the product slips into interchangeable dark crypto UI. Proof counts render as em dashes while the factory scan is catching up. The vault dashboard shows every action at equal weight. The new-vault form is one long panel with two red buttons. Primary red buttons fail WCAG AA. Keyboard focus has no authored ring. At 375px the vault page overflows sideways and the read-only banner clips.

### Does it feel made for Veto?

The hero does. The SAMPLE refusal, stamp, and headline would not survive a logo swap. The vault, new-vault, and lower landing sections could sit on another product with a red accent. The cream receipt is a strong object, then the missing home path and duplicated token name make it feel unfinished.

The automated source scan of `app/` and `components/` returned no regex findings and warned that this undercounts. Rendered URL scans found low contrast on `.btn-red`, placeholder text, receipt caution text, cramped padding on the new-vault mobile CTA, and horizontal overflow on the vault page at 375px. Alignment measurement reported 0 hits. The vault 375px document measured 551px wide.

### What's working

- **Brand peak.** Headline, FOMO color, SAMPLE label, REFUSED stamp, and raised-hand logo read as this product.
- **Receipt metaphor.** Monospace lines, a source under every check, and a stamp make a verdict feel printed rather than dashboarded.
- **Honesty is in the layout.** SAMPLE, labeled demo vault, Day 1 checks kept separate from factory counts, unaudited beta disclaimer.

### Fix first

**Proof counts look broken while the scan is catching up.**  
`/api/proof` can return `live: false` with null counts. The strip shows `—`, the same mark as a missing value.  
Fix: distinct loading and catching-up copy; show `0` only when the live payload says 0.  
Where: `app/page.tsx`

**Primary red buttons fail contrast.**  
White or off-white on `#E5484D` is about 3.3–3.9:1.  
Fix: off-black text on the signal red fill (about 5.0:1), keep `#E5484D` as the brand fill.  
Where: `app/globals.css` `.btn-red`

**No authored keyboard focus.**  
Links, buttons, and inputs rely on the user-agent outline, which is weak on this dark UI.  
Fix: instant `:focus-visible` ring from the FOMO red.  
Where: `app/globals.css`

**Vault page overflows at 375px.**  
The read-only banner, full vault address, and header actions push the document to ~551px. Freeze and Small withdraw sit off-canvas. The banner clips mid-sentence.  
Fix: wrap addresses and banner text, stack header actions, `min-width: 0` on the shell.  
Where: `app/vault/page.tsx`, `app/globals.css`

**Vault loading looks like an empty wallet.**  
While `/api/vault` is in flight the balance reads `— OKB`.  
Fix: “Reading vault on X Layer…” until the payload arrives; error with retry if it fails.  
Where: `app/vault/page.tsx`

**Destructive vault actions have no pause.**  
Freeze, remove token, loosen, and large withdraw fire on one click.  
Fix: confirm freeze, remove, loosen, and large withdraw. Keep the same transactions.  
Where: `app/vault/page.tsx`

**New-vault has two primary red buttons and no step order.**  
Connect, generate key, and create compete. Labels are visual only.  
Fix: three steps, one primary action at a time, associated labels, backup-stored confirmation before create.  
Where: `app/vault/new/page.tsx`

### Worth fixing

**Landing mobile header and sticky CTA fight the hero.**  
Nav wraps above the headline. Sticky CTAs duplicate the hero pair and sit on the first screen.  
Fix: compact mobile header; show sticky CTAs only after the hero actions leave the viewport; keep content clear of the bar.

**SAMPLE card uses a frog emoji.**  
The brief asks for a SAMPLE label, not emoji décor.  
Fix: drop the emoji; keep SAMPLE, the refuse reason, and the stamp.

**Receipt has no way home.**  
After a verdict, exit is Share or Protect my wallet.  
Fix: logo to `/`, Check another token to `/verdict`, retry on error.

**Receipt repeats the token name.**  
Quantum Cat currently prints `量子猫 · 量子猫`.  
Fix: show the name once when name and symbol match.

**Receipt caution color is short of AA.**  
`#9a6b12` on cream is about 4.15:1.  
Fix: darker caution ink on brand off-white paper.

**Placeholder text fails AA.**  
Browser `#757575` on `#101012` is about 4.1:1.  
Fix: token placeholder color at or above 4.5:1.

**Vault and new-vault inputs are unlabeled or placeholder-named.**  
Fix: visible labels bound with `htmlFor`.

**Status and errors sit at the bottom of a long vault page.**  
Fix: live region under the wallet bar.

**Read-only vault still looks writable.**  
Fix: disable write actions in the read-only view and say why.

**Trust and feature rows repeat the same three ideas.**  
Fix: one three-item strip; keep Day 1 proof and the live factory counts.

**Landing logo is not a home link.**  
Fix: wrap it like the other pages.

**Disabled buttons look active.**  
Fix: disabled opacity and cursor.

**Nav and vault mobile links miss 44px targets.**  
Fix: min-height 44px on those links.

### Polish

- Tighten type scale and spacing to a 4px rhythm.
- Replace one-off inline font sizes with role classes.
- Theme selection, caret, and tabular numbers.
- Keep the stamp slam as the one authored motion; skip GSAP.
- Receipt paper uses brand off-white `#EDEBE6`.
- Fees value uses the same numeric size as the other proof cells.

### How different visitors fare

- **A first-time trader** meets FOMO control on the landing page, then ML-DSA-65 and a hex allowlist on `/vault/new` with no step order.
- **Someone on a phone** gets a wrapped header, duplicated CTAs, a clipped vault banner, and a sideways-scrolling vault.
- **A keyboard or low-vision user** gets failing red-button contrast, unlabeled fields, and no authored focus ring.
- **A careful operator** can freeze or loosen with one tap, and can mistake catching-up proof dashes for zeros.

### Design health: 17 of 40, poor

A P1 finding caps the rating at Acceptable even when the number is lower; 17/40 is Poor.

| | Score | What would raise it |
|---|---|---|
| You can tell what's happening | 2 | Proof catching-up state, vault loading, live status |
| Speaks the visitor's language | 2 | Plain new-vault steps, less auditor prose in the first scan |
| Easy to undo and get out | 2 | Receipt home path, freeze confirm |
| Consistent | 2 | One CTA label system, shared type and spacing |
| Prevents mistakes | 1 | Confirm destructive actions, backup stored check |
| Nothing to remember | 2 | Owner-key need next to PQ actions, labeled fields |
| Fast for people who come back | 1 | Labeled lookup, keyboard submit |
| Nothing unnecessary | 2 | One trust strip, quieter vault hierarchy |
| Helps recover from errors | 2 | Retry on verdict and vault load |
| Help when it's needed | 1 | Inline help on withdraw and sessions |

### Worth thinking about

- If the product exists to stop impulsive trades, why does the vault present every action as a peer?
- Should catching-up proof ever share a glyph with a real zero?
- Is the receipt the product object, and if so why do money screens abandon its calm?

## Audit

### Audit Health Score

| # | Dimension | Score | Key Finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | 1 | Red CTA contrast fail, no authored focus, unlabeled inputs, caution contrast |
| 2 | Performance | 3 | Lean CSS/JS; Google fonts; stamp animation is transform/opacity |
| 3 | Theming | 2 | Tokens exist; many hardcoded colors and inline styles |
| 4 | Responsive Design | 1 | Vault 375px overflow, clipped banner, sticky CTA on first screen |
| 5 | Implementation Integrity | 2 | Hero is specific; vault/new-vault drift into generic admin chrome |
| **Total** | | **9/20** | **Poor** |

A P1 issue caps the word at Acceptable; the score stays 9/20 Poor.

### Implementation Integrity Verdict

**Fail as a full product system, pass as a brand hero.**  
The landing hero, SAMPLE card, and receipt stamp are product-specific. The vault dashboard, new-vault form, and lower landing bands use generic bordered panels, equal-weight actions, and inline type. Detector evidence agrees on contrast and overflow; it does not judge hierarchy.

### Executive Summary

- Audit Health Score: **9/20** (Poor)
- Issues: P0 0, P1 8, P2 12, P3 4
- Top issues: CTA contrast, vault mobile overflow, proof/vault loading, missing focus, unlabeled forms, two primary CTAs on new-vault, receipt dead-end, sticky CTA overlap risk
- Next: typeset, layout, adapt, harden, then polish. No contract or API changes.

### Detailed Findings by Severity

**[P1] Primary button contrast**  
Location: `.btn-red`  
Category: Accessibility  
Impact: Primary actions fail WCAG AA.  
WCAG: 1.4.3  
Recommendation: off-black label on `#E5484D`.

**[P1] Vault horizontal overflow at 375px**  
Location: `app/vault/page.tsx`, `.banner`, `.main`  
Category: Responsive  
Impact: Freeze and withdraw leave the screen; banner clips.  
Recommendation: wrap, stack, constrain width.

**[P1] Missing focus-visible styles**  
Location: `app/globals.css`  
Category: Accessibility  
Impact: Keyboard users cannot see location.  
WCAG: 2.4.7  
Recommendation: global `:focus-visible`.

**[P1] Proof and vault loading states**  
Location: `app/page.tsx`, `app/vault/page.tsx`  
Category: Implementation Integrity  
Impact: Dashes read as failure or empty funds.  
Recommendation: explicit loading, catching-up, error, and live-zero states. Do not change `/api/proof`.

**[P1] Unlabeled form fields**  
Location: vault and new-vault inputs  
Category: Accessibility  
WCAG: 1.3.1, 3.3.2  
Recommendation: visible labels with `htmlFor`.

**[P1] New-vault competing primaries**  
Location: `app/vault/new/page.tsx`  
Category: Implementation Integrity  
Impact: first-run flow has no single next action.

**[P1] Receipt has no home or retry**  
Location: `app/verdict/[token]/page.tsx`  
Category: Accessibility / recovery

**[P1] Placeholder and receipt caution contrast**  
Location: `input`, `.warn`  
Category: Accessibility  
WCAG: 1.4.3

**[P2] Sticky CTA duplicates hero actions on first paint**  
**[P2] SAMPLE emoji**  
**[P2] Duplicated receipt name/symbol**  
**[P2] Read-only vault still shows enabled writes**  
**[P2] Status line at page bottom**  
**[P2] Touch targets on nav links**  
**[P2] Disabled buttons look enabled**  
**[P2] Hardcoded colors and inline type**  
**[P2] Repeated trust/feature bands**  
**[P2] Receipt clock looks like chain time**  
**[P2] Allowlist addresses overflow**  
**[P2] Landing logo not linked**

**[P3] Fees cell uses inline font-size**  
**[P3] Middle-dot meta strings**  
**[P3] Decorative arrow on Open a vault**  
**[P3] Browser selection and caret unthemed**

### Patterns and systemic issues

- Contrast was checked for body muted text (`#9a968e` on `#0b0b0c` is 6.68:1, pass) and missed on filled red buttons.
- Spacing and type are mostly one-off values rather than a scale.
- Honesty copy is present; loading presentation undermines it.
- Mobile layout assumes desktop wrapping will be enough.

### Positive findings

- `prefers-reduced-motion` already disables the stamp slam and shake.
- Buttons and inputs already use 44px min-height.
- Proof strip is wired to live factory data and does not invent users.
- SAMPLE, demo vault, and unaudited disclaimer are already in the UI.
- Receipt sources stay attached to each check.

## Skill constraints applied to the pass

- **Impeccable:** keep the incumbent brand; refine, do not rebrand. Contrast, focus, states, spacing, type.
- **Hallmark:** no invented metrics, no emoji icon, no decorative arrows, tokens for color and type, focus and reduced motion. SAMPLE, REFUSED, and the FOMO headline stay because the brief pins them.
- **Emil Kowalski:** CSS only; press feedback; no `transition: all`; reduced motion keeps the stamp visible.
- **GSAP:** not used. The stamp does not need a timeline, scroll, or loop.
- **Taste:** one subject on the landing (the refusal), real product surfaces, labeled samples, no fake counts.

## Recommended actions

1. Fix contrast, focus, overflow, loading, labels, and competing CTAs.
2. Tighten type, spacing, hierarchy, empty/error/disabled states.
3. Re-check landing, verdict, demo vault, and new-vault at desktop and 375px.
4. Run build and tests.

Questions skipped: this audit is the required first step of a design pass that already asked for the fixes.

## What changed

Contracts and API routes are unchanged. Brand colors, headline, SAMPLE label, REFUSED stamp, raised-hand logo, live proof rules, labeled demo vault, and the unaudited beta disclaimer stay in place.

### Tokens, type, and states

- Design tokens for ink, paper, placeholder, focus, spacing, radius, and measure.
- Type scale and 4px spacing rhythm on landing, verdict, vault, and new-vault.
- Global `:focus-visible` ring in FOMO red.
- `.btn-red` uses off-black text on `#E5484D` (about 5.0:1).
- Placeholder, caret, selection, disabled, and press feedback (`scale(0.97)`).
- `prefers-reduced-motion` keeps the stamp visible and skips slam/shake.
- Skip link to `#content`.

### Landing

- SAMPLE card no longer uses a frog emoji. SAMPLE, refuse reason, and REFUSED stamp remain.
- Logo links home.
- Proof strip distinguishes loading, catching-up, error, and live values, including an honest `0`.
- Sticky mobile CTAs appear only after the hero actions leave the viewport, with footer clearance so they do not cover the disclaimer.
- One trust strip. Day 1 checks stay separate from live factory counts.

### Verdict

- Token field has a visible label.
- Quantum Cat is a labeled example check, not an endorsement.
- Receipt uses brand off-white paper, darker caution ink, and a single token name when name and symbol match.
- Logo returns home. Check another token returns to `/verdict`. Errors offer retry. Loading uses a skeleton.

### Vault dashboard

- Read-only banner and addresses wrap at 375px. No sideways scroll.
- Mobile header includes the logo and section links.
- Loading reads “Reading vault on X Layer…”. Errors offer retry. Activity has its own loading and error copy.
- Inputs have visible labels.
- Freeze, remove token, loosen, and large withdraw ask for confirmation. The same contract calls run after confirm.
- Read-only demo vault keeps write actions disabled and labeled as the team demo vault.
- Pending change uses a linear time meter.

### New vault

- Three steps: connect, generate owner key, set rules and create.
- One primary red action at a time.
- Create stays disabled until the owner key exists and “I stored the backup file offline” is checked.
- Fields have visible labels.

### Verification

- `npx tsc --noEmit`, `npm run build`, and `npm test` (forge, live PQ precompile check, Telegram webhook).
- Desktop and 375px review of landing, Quantum Cat verdict, labeled demo vault, and new-vault.
