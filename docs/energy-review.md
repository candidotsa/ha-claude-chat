# Energy bill review — specification

Status: **proposal**, not implemented yet. Written by AI (Claude) on 25/12/2026, from a manual
review done in Claude for a household in Portugal.

## 1. Goal

Claude Chat checks the household's electricity bills and tariff on a schedule, without the
user having to remember it:

1. **Check each bill**: arithmetic, prices against the contract, taxes, and the billed kWh
   against what Home Assistant measured.
2. **Balance of the quarter**: consumption and cost, compared with the same quarter last year.
3. **Compare offers**: the current contract against the market offers, for a full year and
   separately for winter and summer, with the household's own consumption profile.
4. **Forecast** the next quarter.
5. **Recommend** what to do and **when** (for example "the discount ends on 2/11, ask for the
   switch by mid-October"), and propose updating the tariff prices in Home Assistant.

The user never has to type numbers: bills come from the chat, an upload or the mailbox, and
consumption comes from Home Assistant.

## 2. User stories

- As a user, I drop my latest bill in the chat (or forward the email) and get told whether it
  is right, and why not if it is wrong.
- Every quarter I get a short summary (notification or Telegram) with the balance, the three
  cheapest offers for my profile, a forecast and the recommended action with its date.
- If no bill arrived for a while, the app asks me for it.
- I can see my contract, my bills and past reviews on one page.
- Nothing changes in my home or contracts without my confirmation.

## 3. Scope

**Version 1**

- Electricity, one household, one contract at a time.
- Bills in PDF; country-specific knowledge for Portugal first, generic logic for any country.
- Only administrators see this feature (bills hold financial and personal data).

**Out of scope**

- Switching supplier automatically or contacting suppliers.
- Gas and water (the data model leaves room for them).
- Dynamic (hourly) tariffs in the comparison: version 1 flags them as an option to study.

## 4. How it works

```
 bill PDF ──► (chat attachment │ upload │ IMAP mailbox via the integration)
                         │
                         ▼
               review job (non-interactive agent run, "review" mode)
                 ├─ ha-mcp, read-only: Energy dashboard grid statistic, hourly history,
                 │                     off-peak sensor, device energy
                 ├─ WebSearch / WebFetch: offers and regulator data (sources cited)
                 └─ energy tools (in-process MCP server): split, bill cost, compare
                         │
                         ▼
     /config/energy/*  (contract, bills, reviews, offers)  ──►  review conversation
                                                         ──►  notification / Telegram
                                                         ──►  optional HA sensors
```

### 4.1 Getting the bills

1. **Chat**: attaching a PDF that looks like an electricity bill offers a "Review this bill"
   button. Attachments already exist (`lib/anexos.mjs`).
2. **Upload** on the Energy page.
3. **Mailbox** (the "forward the email" case), through Home Assistant's
   [IMAP integration](https://www.home-assistant.io/integrations/imap): the user points it at a
   folder or label (for example a Gmail filter that labels the supplier's emails "Bills").
   - The Claude Chat integration adds the action `claude_chat.review_bill` with `entry`, `uid`
     and optionally `part`.
   - The integration calls `imap.fetch` to find the PDF part and
     [`imap.fetch_part`](https://www.home-assistant.io/actions/imap.fetch_part/) to get it,
     then posts the file to the app (`POST /api/energia/faturas`, authenticated with the app
     token, like Assist).
   - A blueprint ships with the integration: trigger on the `imap_content` event with sender
     or subject filters, action `claude_chat.review_bill`. The user only fills in the sender.
   - The app never stores mail credentials: Home Assistant keeps them.

### 4.2 Consumption from Home Assistant

- Grid import statistic: read from the Energy dashboard preferences (`stat_energy_from` of the
  grid source), with a manual override in the settings.
- Hourly `change` statistics for each bill period (chunks of about 24 days per call), and
  monthly statistics for the last 13 months.
- Split into tariff periods (off-peak / peak, or more) by, in order of preference:
  1. a binary sensor or enum sensor of the current period, if the user has one (for example
     the `ha_universal_energy_scheduler` integration), read from its history;
  2. the built-in period tables for the user's country, tariff and cycle (Portugal: daily and
     weekly cycles, winter and summer, and the ERSE periods that change between July and
     December 2027).
- Hours with an impossible value (more than the contracted power allows) are data gaps
  recovered at once: flag them and report a range instead of a single number.
- Optional: device energy sensors (heaters, car charger, water heater) to explain changes.

### 4.3 Market offers

- WebSearch and WebFetch are already allowed in the agent.
- Per-country source list, used first, with the date of the prices:
  - Portugal: ERSE offers file and simulator, ERSE quarterly bulletin, the suppliers'
    standardised offer sheets (fichas normalizadas), then comparators.
  - Spain: CNMC comparator. France: energie-info.fr comparator. Italy: ARERA Portale Offerte.
    Other countries: comparators, then suppliers' sites.
- Every offer is stored with: prices per period, power or fixed charge, extra charges,
  conditions (direct debit, e-billing, membership, electric vehicle, loyalty period, discount
  duration), cycles available, source URL and price date.
- Conditions are shown, never ignored: an offer that needs a membership shows its fee.

### 4.4 The review job

A review is a normal agent run with its own mode (`modo: 'review'`):

- **System prompt** with the review procedure (section 6), the stored contract and the last
  review.
- **Tools**: ha-mcp read-only tools, WebSearch, WebFetch, Read/Write limited to
  `/config/energy/`, and the energy tools below. Anything that changes Home Assistant is
  refused in this mode; proposals become confirmation cards in the review conversation.
- **Energy tools** (in-process MCP server created with the Agent SDK), so the numbers are
  computed by code and not by the model:
  - `energy_split(statistic, start, end, plan)` → kWh per tariff period, gaps found.
  - `bill_cost(consumption, prices, rules)` → cost with taxes, line by line.
  - `compare_offers(profile, offers, rules, seasons)` → yearly and seasonal costs, best single
    offer, best winter/summer pair.
  - Country rules live in data files (`rules/pt.json`, …): taxes and reduced-rate bands, social
    tariff discounts, fixed fees, switching rules.
- **Output**: a JSON result (schema in section 5) plus a readable summary in the user's
  language, saved as a conversation with `origem: 'review'`.

### 4.5 When it runs

- **On each new bill** (any of the three inputs).
- **Quarterly**, by default on day 5 of January, April, July and October at 10:00 local time.
  Configurable.
- **Reminders**: if no bill arrived in N days (default 45), the app shows a card "Send me your
  latest bill" and sends a notification.
- **Dates from the contract**: when a discount or a fixed price ends, the app schedules a review
  about 5 weeks before, so there is time to switch (Portugal: up to 3 weeks).
- **On demand**: "Review now" button, and the action `claude_chat.review_energy` for
  automations.
- The scheduler lives in the app (a small timer that checks due jobs every few minutes and
  stores the next run in `/data/energy/schedule.json`), so it survives restarts.

### 4.6 Results

- **Review conversation** in the app, with the summary, tables and sources.
- **Notification**: Home Assistant persistent notification, plus an optional `notify` service
  chosen by the user (for example a Telegram chat). The summary must not contain tax numbers,
  bank details, the supply point code, the address or the contract number.
- **Energy page** (admins only): contract card, list of bills with ✓ or ⚠, last review,
  offers table, monthly cost chart, buttons "Send bill" and "Review now".
- **Optional sensors** through the integration: `sensor.claude_chat_last_bill_total`,
  `sensor.claude_chat_last_bill_check` (ok / problem), `sensor.claude_chat_next_review`,
  `sensor.claude_chat_best_offer_saving`.
- **Proposals with confirmation**: update the tariff prices in Home Assistant
  (`ha_universal_energy_scheduler` options or the Energy dashboard price). Never applied
  without the user's OK.

## 5. Data

Files in `/config/energy/` (editable with the File editor, included in backups); PDFs in
`/data/energy/bills/`.

| File | Content |
|---|---|
| `contract.json` | supplier, offer name, start date, tariff and cycle, power, prices with validity dates, discounts with end dates, social tariff, extra charges, loyalty period |
| `bills/<id>.json` | supplier, issue date, period, kWh per tariff period, prices, power days, discounts, taxes, total, HA kWh for the same period, check result and problems found |
| `reviews/<date>.json` | quarter balance, offers compared (with sources), yearly and seasonal costs, strategy, forecast, recommendation and action date |
| `offers/<date>.json` | snapshot of the offers found |
| `settings.json` | country, schedule, grid statistic, period sensor, seasons, notify target, reminder days, IMAP sender filter |

Privacy: the stored summaries keep only what the review needs. Tax number, bank details,
supply point code and address stay only in the PDF.

## 6. Review procedure (what Claude must do)

1. Read `contract.json`, the last review and any new bills.
2. For each new bill: extract all lines; recompute every line and the total with `bill_cost`;
   check prices against the contract, the reduced tax band, social tariff lines, fixed fees and
   discounts; compare the kWh per period with `energy_split` (expected difference under about
   2 %). Report "correct" or list each problem with its value.
3. Update `contract.json` when a bill shows new prices, and propose the matching change to the
   tariff integration.
4. Quarter balance: kWh and cost per period, comparison with the same quarter last year,
   biggest device changes if device sensors exist.
5. Offers: search the sources of section 4.3, keep only offers available for the user's
   tariff, cycle and power, note conditions and dates.
6. Compare with `compare_offers`: next quarter, next 12 months (monthly profile of the last
   12 months), winter and summer separately; single offer against a winter/summer pair, taking
   into account discount end dates and switching time.
7. Forecast the next quarter (same quarter last year, adjusted by the recent trend).
8. Recommend: keep or switch, to which offer, and the date to act. Say which numbers are
   confirmed and which are estimates.

## 7. Settings

| Setting | Default |
|---|---|
| Energy review on/off | off |
| Country | from Home Assistant |
| Schedule | quarterly, day 5, 10:00 |
| Grid import statistic | from the Energy dashboard |
| Tariff period sensor | none (use built-in tables) |
| Winter / summer months | October–March / April–September |
| Notify service | none (persistent notification only) |
| Reminder after N days without a bill | 45 |

## 8. Milestones

1. **Manual review in the chat**: "Review this bill" on PDF attachments, `/config/energy/`
   files, energy tools with Portugal rules, review mode with read-only tools.
2. **Schedule and reminders**: quarterly runs, contract-date runs, reminders, notifications.
3. **Mailbox**: `claude_chat.review_bill` action in the integration, IMAP blueprint, upload
   endpoint.
4. **Energy page and sensors**.
5. **More countries**: rules files and source lists for Spain, France, Italy and Germany.

## 9. Acceptance test (from the manual review)

A real bill (Portugal, bi-hourly weekly cycle, 6.9 kVA, social tariff, 20 % discount),
period 3/11–20/12/2026, split in two power periods (5.75 kVA for 11 days, 6.9 kVA for
37 days):

- Billed: 1490 kWh off-peak, 372 kWh peak, total 150.90 € (electricity 147.88 € +
  audiovisual contribution 3.02 €). Reduced VAT (6 %) on 73 + 247 kWh, i.e. 200 kWh per
  30 days.
- Home Assistant grid statistic for the same period: 1876 kWh (+0.7 %), split
  about 1483–1497 off-peak and 379 peak (one data gap of 13.6 kWh in a single hour).
- `bill_cost` with the contract prices must reproduce the total within 0.10 €.
- Expected verdict: **correct**.

## 10. Open questions

- Subscription use: a quarterly review uses one long agent run with several web searches;
  measure it and show it in the settings.
- Offer data: whether a regulator file can be fetched directly (Portugal) instead of searching.
- Several contracts (two homes) in a later version.
- Whether to store the PDFs at all, or only the extracted data, by default.
