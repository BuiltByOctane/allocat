# AlloCat AI-native roadmap (research and order)

Date: 2026-12-21. Status: agreed order; projects 1 and 2 have their own design (`2026-12-21-ai-premium-and-planner-design.md`).

## Why

The AI tab is to become the main way to run AlloCat: ask, plan and change your money by talking to it. Every AI feature becomes **Premium**. Free accounts see the AI features locked, with one small free try each. Billing does not exist yet; Premium is switched on per account by an admin until a billing project lands.

## Where AlloCat is today

- AI tab (`/chat`) is a modes hub: Chat, Voice log (Claude + ElevenLabs, built), Bill log (Claude, bills and statements, built), Budget planning (today just Chat with a starter prompt).
- Chat runs on OpenRouter's free model, read-only, context pasted into the system prompt, last 8 messages, no history kept, 30 messages per day for everyone.
- Weekly insight and overspend notification text also use OpenRouter, each with a static fallback.
- No billing, no tiers ("free for everyone" in code and docs). Writes are offline-first: IDB, then the sync queue, then server actions.
- Claude API key available; models used: `claude-opus-5-5` ($4 / $20 per million tokens in / out, cache reads $0.20).

## What others do (2026)

- Copilot Money and Monarch: an in-app assistant that proposes budget changes and asks before editing.
- Cleo: the most autonomous ("Autopilot" reportedly acts without asking).
- Rocket Money: "Rowan", a text-based agent built with Anthropic.
- YNAB and Monarch: MCP servers so outside assistants can read the budget.
- India: AI insights and subscription alerts are becoming standard; premium tiers sit around ₹349 to ₹999 a year (Fold, Walnut, ET Money; blog figures, unverified).

Sources: treasury.sh/learn/best-ai-budgeting-apps, candor.money/best-ai-personal-finance-tools, fyn.fyi/blog/best-ai-personal-finance-tools, wetheflywheel.com/en/ai/agents/personal-finance, useluminix.com (2026 landscape), rupeepath.org, thinkoutloud.in.

## Decisions so far (user)

- All AI runs on the Claude API; OpenRouter is removed (project 1 moves the weekly insight and overspend texts to Claude).
- Changes from the AI are shown as a card with Apply; nothing is written without a tap.
- All AI is Premium. Free accounts see locked cards plus one small try per feature.
- Premium is granted by an admin for now; billing is a later, separate project.
- Build order: 1 Premium gate, 2 AI Planner chat, 3 Month-end review, 4 smaller AI tools.
- Planner architecture: Claude reads data on the server with tools and proposes changes; the phone applies them.

## The four projects

1. **Premium gate.** Entitlement per account, admin switch, free-try counters, locked cards and Premium sheet, one server check on every AI route (chat, voice, bill, background AI text), usage and cost log for admin.
2. **AI Planner chat.** Replaces OpenRouter chat with Claude: one conversation that answers from live data (read tools) and proposes changes as Apply cards (budget, categories, items, spends, goals, next cycle plan). Chat and Budget planning merge into it. History kept on the device.
3. **Month-end review.** At cycle end, or after a statement import: what happened, where money leaked, next cycle's plan as one Apply card, three saving tips. Reuses Planner tools and cards; becomes a Planner entry point plus a notification.
4. **Smaller AI tools**, each a Planner skill or a small screen:
   - What-ifs: "Can I afford a ₹40k phone in March?" (projection over cycles and goals).
   - Debt payoff plan: avalanche or snowball, with a payment schedule as an Apply card.
   - Subscription finder: recurring merchants from the ledger, with yearly cost.
   - Smart nudges: Claude-written pace alerts beyond today's overspend text.
   - Search in plain language: "Swiggy spend last 3 months" (largely covered by Planner read tools).
   - Memory: the Planner remembers payday, goals and preferences across chats.
   - Native languages in chat (Hindi, Tamil and others; Claude handles them already).

Later candidates, not planned: shared or family budgets with AI mediation, festival and annual-expense planner (Diwali, insurance), MCP server so outside assistants can read AlloCat.

## Cost and pricing notes

- A Planner message with tools at `claude-opus-5-5`, effort medium: roughly 8K to 20K input tokens (much of it cached system prompt and tools) and 300 to 1,500 output tokens: about $0.02 to $0.05, roughly ₹2 to ₹4. A Bill log statement: about ₹5 to ₹15. A Voice log recording: Claude about ₹0.5 plus ElevenLabs credits.
- A Premium user sending 10 Planner messages a day costs roughly ₹600 to ₹1,200 a month at list prices. That is far above typical Indian app pricing, so before billing: measure real cost per Premium user (project 1 logs it), use prompt caching aggressively, and consider `claude-sonnet-5-5` or lower effort for simple turns. Price and model choice are the user's decision, informed by that data.
- Burst limits only, no daily cap (user decision for Voice log, applied to all AI); the usage log and per-feature kill switches are the safety net.

## Non-goals of the roadmap

- Taking payments (separate billing project: Play Billing for Android, a web gateway such as Razorpay; Play policy requires Play Billing for digital features in the Android app).
- The AI writing data without a tap, or touching accounts, auth or settings outside money data.
- Moving SMS parsing to the AI (Play SMS policy: SMS text stays on the device).
