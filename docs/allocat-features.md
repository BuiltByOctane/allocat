# AlloCat: what it is and what it does

*Checked against the code on 24 December 2026.*

## What AlloCat is

AlloCat is a personal finance app. You plan a budget, log what you spend, and see what is left. It also tracks your assets, debts, savings goals and money you have lent, and combines them into one net worth figure.

Three things set it apart:

- **Spends can log themselves.** On Android, AlloCat reads incoming bank and UPI payment SMS and puts each spend in your budget.
- **It works offline.** Your data is kept on the device and syncs when there is a connection. AI features need the internet.
- **AI can do the entry work.** You can say your spends, upload a bill or bank statement, or ask for a budget plan.

Everything except AI is free. AI features are part of AlloCat Premium, with a small free try for every account.

### Where it runs

| Platform | How | Automatic SMS logging |
|---|---|---|
| Android | App from Google Play (Android browsers are sent there) | Yes |
| iPhone | Web app, can be added to the Home Screen | Through an Apple Shortcuts automation |
| Desktop | Web app, can be installed | No |

### How the app is laid out

There are five tabs: **Home**, **Budget**, **AlloCat AI**, **Wealth** and **Profile**.

## Free features

### Home

- Shows what is left to spend this cycle, the amount spent and the days remaining.
- Labels your pace: On track, Spending fast or Over budget.
- **Quick log:** enter an amount, pick a budget item and save. Category tiles show how much each category has left.
- Shows how many captured spends still need sorting.

### Budget

- **Starts on your payday.** A budget cycle can begin on any day from 1 to 28, or on the last day of the month.
- **Four fixed categories:** Needs, Wants, Savings and Other. Each holds your own items, such as Rent or Groceries.
- **Guided first plan.** Onboarding asks for your monthly amount and payday, then splits the money 50/30/20, 60/20/20 or 40/30/30. You can adjust everything or skip it.
- **Edit mode** changes the budget total, category totals and items in one place, and shows money not yet assigned.
- **Reuse past plans.** Copy an earlier cycle into a new one, or start from scratch.
- **Linked items.** Link an item to an asset, goal or debt, and spends on that item update it too.
- Each item has its own page with its budget, spending and transactions.

### Logging and sorting spends

- **Manual log** with an optional note.
- **Split a spend** across several budget items.
- **Share to AlloCat:** where the installed web app supports sharing, shared text opens the log form with the amount filled in.
- **Transaction history** with search and filters for month, budget item and source (SMS or manual).

### Automatic SMS logging

**On Android:**

- Picks up new bank and UPI payment messages, even when the app is closed.
- Reads the amount and merchant on the phone, without AI.
- Learns from you: choose an item for a merchant once, and later spends there can be logged automatically.
- Tracks money going out only. Incoming credits are ignored.
- Spends are sorted into Pending, Allocated and Blocked. You can rename, move, split or delete them, send them back to Pending, or block messages that are not real transactions.

**On iPhone:** Apple does not let apps read SMS. Instead, a Shortcuts automation sends the text of bank messages to AlloCat. The server reads it and does not store it. Spends from known merchants are allocated the next time you open the app. There is a setup guide at `/guides/iphone-sms`.

### Wealth

| Section | What you can do |
|---|---|
| **Net worth** | See assets minus debts, the trend, the monthly change and each holding's share. Add money, withdraw or update an asset's value, with full history. |
| **Debt** | Track the amount, what is left and the percentage paid. Log payments and see payment history. Paid debts move to Closed. |
| **Money lent** | Track who owes you, record returns and see what is settled. |
| **Goals** | Set a target, add savings and see progress. Goals count towards net worth until you mark them achieved. |

### Notifications

- Alerts when an item reaches 90% of its budget, goes over, or is on course to run out early.
- Alerts for captured spends that need sorting, plus optional confirmations for automatic ones.
- A reminder to set up a new cycle's budget (Android).
- An optional weekly summary each Sunday (Android). Premium accounts get an AI-written version.
- An in-app inbox and a choice of notification sounds.

### Profile and settings

- Name and avatar, light or dark mode, and budget cycle day.
- 15 currencies, including INR, USD, EUR, GBP, AED and SGD.
- Sign in with email or Google.
- Send feedback, log out, or permanently delete the account and its data.

## AI features (Premium)

| Feature | What it does | Free try | Premium cost |
|---|---|---|---|
| **Chat** | Answers questions about your budget, spending, goals, debts and net worth. | 5 messages | 3 credits a message |
| **Voice log** | Say "240 on coffee and 90 for the metro" and it lists the spends for you to confirm. Supports English and nine Indian languages, or detects the language. | 1 recording | 1 credit |
| **Bill log** | Reads a bill (photo or PDF) or bank statement (PDF or CSV) and matches each line to your budget. Statements skip spends you already logged. | 1 document | 2 credits a bill, 15 a statement, 1 a follow-up message |
| **Budget planning** | Asks 4 to 6 questions based on your own numbers, then proposes a plan for this cycle or the next. | Uses 1 Chat message | 6 credits |

**You stay in control.** Chat and Budget planning propose changes on a card, and nothing changes until you tap Apply. You can undo it afterwards. They can change budget totals and items, move money, log spends, and add or edit goals. Voice log and Bill log also wait for your confirmation.

### Premium pricing

Premium is sold through Google Play in the Android app. Prices below are for India.

| Plan | Regular price | New customer offer |
|---|---|---|
| Monthly | ₹199 a month | ₹99 for the first month |
| Yearly | ₹1,799 a year | ₹1,499 for the first year |

- Premium includes 150 credits a month, with up to 30 usable per day.
- Subscribers can buy extra credits: 25 for ₹49, 50 for ₹99 or 110 for ₹199. These do not expire and have no daily limit.
- Founding members get their own first-year price: ₹99 a month or ₹899 for the year.
- If an AI request fails, its credits are returned.

> **Status:** purchases are controlled by a switch (`billing_enabled`) that is off by default. While it is off, the app shows "Request access" instead. Check `/admin/config` for the live setting.

## Privacy

- **Android SMS:** the message text and sender stay on the phone. Only details such as the amount, merchant and date are synced. The app cannot read your existing inbox.
- **Voice log:** audio goes to ElevenLabs for transcription, and the text goes to Claude.
- **Bill log:** bill images or extracted text go to Claude. Identifiers found in extracted text are masked on the device first.
- **Chat and Budget planning:** the budget and wealth data needed to answer is sent to Claude. Conversation history is kept on your device.
- **Analytics:** usage is anonymous and leaves out amounts, merchant names and SMS text.

## Admin portal (internal)

The team has a private area at `/admin` for usage and growth numbers, user accounts, subscriptions and credits, the feedback inbox, the waitlist, broadcast notifications, and switches that turn features on or off.

## Technology in brief

Next.js and React for the app, Supabase for the database and sign-in, on-device storage for offline use, and Capacitor for the Android app. AI runs on Claude, speech to text on ElevenLabs, and subscriptions on Google Play through Adapty.
