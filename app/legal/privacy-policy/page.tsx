import Link from "next/link";
import { DocHeader } from "@/components/doc/DocHeader";
import { Icon } from "@/components/ui/Icon";

export const metadata = {
  title: "Privacy Policy | AlloCat",
  description:
    "How AlloCat handles your data, including on-device parsing of transaction SMS.",
  alternates: { canonical: "https://allocat.xyz/legal/privacy-policy" },
};

const UPDATED = "24 December 2026";

export default function PrivacyPolicyPage() {
  return (
    <main className="page doc" id="top">
      <DocHeader />
      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title">Privacy Policy</h1>
        </div>
      </div>

      <section className="section" aria-labelledby="summary-title">
        <div className="card card--hero doc-intro">
          <span className="doc-intro-icon" aria-hidden="true">
            <Icon name="solar:shield-check-bold" />
          </span>
          <h2 className="section-title" id="summary-title">
            Summary
          </h2>
          <p className="prose">
            AlloCat is a personal-finance app operated by Octane Innovations. Your
            financial data is yours. We
            collect the minimum needed to run the app, we never sell your data, and
            we never share it with third-party advertisers or data brokers. On
            Android, the raw content of your SMS messages never leaves your device.
            On iPhone, if you set up automatic capture, the text of matching bank
            messages is sent to us to be read and is never stored.
          </p>
          <div className="chip-wrap">
            <span className="chip chip--neutral">
              <Icon name="solar:calendar-linear" />
              Last updated: {UPDATED}
            </span>
          </div>
        </div>
      </section>

      <section className="section">
        <h2 className="section-caption">On this page</h2>
        <nav className="chip-wrap" aria-label="Policy sections">
          <a className="chip-filter" href="#sms-android">SMS on Android</a>
          <a className="chip-filter" href="#sms-iphone">SMS on iPhone</a>
          <a className="chip-filter" href="#data-stored">Data we store</a>
          <a className="chip-filter" href="#retention">Retention</a>
          <a className="chip-filter" href="#authentication">Sign-in</a>
          <a className="chip-filter" href="#use">How we use data</a>
          <a className="chip-filter" href="#analytics">Analytics</a>
          <a className="chip-filter" href="#ai">AI features</a>
          <a className="chip-filter" href="#voice">Voice log</a>
          <a className="chip-filter" href="#bill">Bill log</a>
          <a className="chip-filter" href="#payments">Payments</a>
          <a className="chip-filter" href="#notifications">Notifications</a>
          <a className="chip-filter" href="#choices">Deletion</a>
          <a className="chip-filter" href="#children">Children</a>
          <a className="chip-filter" href="#changes">Changes</a>
          <a className="chip-filter" href="#contact">Contact</a>
        </nav>
      </section>

      <Section id="sms-android" title={<>SMS transaction tracking <span className="section-sub">(Android)</span></>}>
        <p>
          AlloCat&rsquo;s core feature is automatic spend tracking from your
          bank/UPI <strong>transaction</strong> SMS (&ldquo;SMS-based money
          management&rdquo;). To support this on Android, the app uses the{" "}
          <code>RECEIVE_SMS</code> permission. We handle this data as follows:
        </p>
        <ul className="bullets">
          <li>
            <strong>On-device parsing.</strong> When a new SMS arrives, it is
            examined <strong>on your device</strong>. Only messages that look like
            a financial transaction (a debit/credit with an amount) are processed.
            One-time passwords (OTPs), personal messages, and promotional texts are
            filtered out and discarded immediately.
          </li>
          <li>
            <strong>The raw SMS never leaves your device.</strong> The full message
            text and the sender are stored only in local storage on your phone (for
            display and de-duplication). They are <strong>not</strong> uploaded to
            our servers.
          </li>
          <li>
            <strong>No third parties.</strong> SMS content is never sent to any
            third-party service, advertiser, or AI provider. All parsing is local.
          </li>
          <li>
            <strong>We do not read your SMS inbox.</strong> AlloCat only inspects
            messages as they arrive; it does not request the <code>READ_SMS</code>{" "}
            permission and never reads your existing stored messages.
          </li>
          <li>
            <strong>What syncs to your account.</strong> Only the fields extracted
            from a transaction SMS - the amount, currency, a normalized merchant
            name, the direction (spend/credit), and a date - together with a
            one-way hashed de-duplication key, are synced to your account so your
            budgets stay consistent across devices.
          </li>
        </ul>
      </Section>

      <Section id="sms-iphone" title={<>SMS transaction tracking <span className="section-sub">(iPhone, optional)</span></>}>
        <p>
          iPhone apps cannot read SMS. If you choose to set it up, an automation
          you create in Apple&rsquo;s Shortcuts app sends the text of incoming
          messages that contain a keyword you pick (for example
          &ldquo;debited&rdquo;) to AlloCat. We handle this data as follows:
        </p>
        <ul className="bullets">
          <li>
            <strong>Only what you choose.</strong> AlloCat never sees any message
            unless it matches the keyword in your own automation. The sender is
            not sent.
          </li>
          <li>
            <strong>Read once, never stored.</strong> Our server reads the message
            text in memory to find the amount and merchant, using the same parser
            as the Android app, then discards it. It is not written to our
            database or our logs, and is never sent to any third party or AI
            provider.
          </li>
          <li>
            <strong>What is kept.</strong> The same extracted fields as on Android
            - amount, currency, merchant, direction and time - plus one-way hashed
            keys used to avoid duplicates.
          </li>
          <li>
            <strong>Your key.</strong> The shortcut identifies your account with a
            personal key. We store only a one-way hash of it. You can switch it off
            at any time in the app, which stops all capture immediately.
          </li>
        </ul>
      </Section>

      <Section id="data-stored" title="Data we store for your account">
        <p>
          When you sign in, we store the data you create in the app - budgets,
          categories, goals, debts, assets, net-worth snapshots, and the extracted
          transaction fields described above. This is kept in our managed database
          (Supabase) and is associated with your account so it can sync across your
          devices. It is transmitted over encrypted connections. Our database and
          our servers (Vercel) are in Mumbai, India.
        </p>
      </Section>

      <Section id="retention" title="How long we keep data">
        <p>
          We keep your account data for as long as you have an account, so it
          can sync across your devices. When you delete your account, your
          budgets, spends, goals, debts, assets, AI and Premium records and
          device notification tokens are deleted with it. Anonymous analytics
          are not linked to your account and are kept by PostHog for a limited
          time. Google Play keeps its own purchase records under Google&rsquo;s
          policies.
        </p>
      </Section>

      <Section id="authentication" title="Authentication">
        <p>
          We support email and Google sign-in. We store your email address and an
          account identifier to operate your account. We do not access your Google
          contacts, email, or other Google data beyond basic profile/email needed
          for sign-in.
        </p>
      </Section>

      <Section id="use" title="How we use your data">
        <p>
          Your data is used solely to provide the app&rsquo;s features: tracking
          budgets and spending, syncing across your devices, and sending you
          notifications you have enabled (for example, a budget-limit alert). We do
          not use it for advertising or marketing, and we do not sell it.
        </p>
      </Section>

      <Section id="analytics" title="Analytics">
        <p>
          Our marketing site (grow.allocat.xyz) counts page views and clicks on
          the download, sign-in and donate buttons so we can tell whether the page
          is doing its job. These counts are <strong>anonymous</strong>: we record
          the event name, a coarse device type (Android, iOS or desktop), the page
          path, and the hostname of the site you arrived from. The marketing site
          does <strong>not</strong> set cookies, use any third-party analytics
          service, or store your IP address, and nothing recorded there can be
          linked back to you or to an AlloCat account.
        </p>
        <p>
          Inside the app (on the web and in the Android app) we use{" "}
          <strong>PostHog</strong> to understand how AlloCat is used, so we can
          tell which features help people and where they get stuck. We record
          which screens you open, which features you use (for example
          &ldquo;added a budget item&rdquo; or &ldquo;made a debt payment&rdquo;),
          how long a session lasts, and a coarse device type (web, installed app
          or Android).
        </p>
        <p>
          These analytics are <strong>anonymous</strong>. They are tied to a
          random identifier stored on your device, not to your AlloCat account,
          email or name, and that identifier is replaced when you sign out. We do{" "}
          <strong>not</strong> send amounts, balances, merchant or category names,
          notes, or any SMS content.
        </p>
        <p>
          We also record some sessions (session replay) to find confusing screens
          and bugs. In these recordings every piece of text, every input field
          and every image is masked on your device before anything is sent, so
          they show the layout and taps but none of your financial details.
        </p>
        <p>
          PostHog processes this data on our behalf. It is not used for
          advertising, not shared with advertisers or data brokers, and not sold.
        </p>
      </Section>

      <Section id="ai" title="AI features">
        <p>
          Some AlloCat features use AI, including the AI chat, Budget planning,
          weekly insights, and certain alert messages. To generate these, we
          send the relevant financial data to our AI provider,{" "}
          <strong>Anthropic</strong> (Claude), which processes the request and
          returns a response. In the AI chat, your messages and the parts of
          your budget, spends, goals, debts and net worth the AI looks up to
          answer are sent with each request; the conversation itself is kept
          only on your device. Budget planning sends your recent budget cycles,
          spending history, goals and debts to write its questions, then your
          answers to make a plan. Changes the AI suggests are applied only when
          you tap Apply. We do{" "}
          <strong>not</strong> send the raw content of your SMS messages to any
          AI provider. This data is used only to produce the feature you asked
          for; it is not used for advertising or marketing, and we do not sell
          it.
        </p>
      </Section>

      <Section id="voice" title="Voice log">
        <p>
          Voice log lets you say what you spent instead of typing it. It only
          listens after you tap the orb and stops when you tap again, after a
          minute, or after a few seconds of silence. While it listens, your
          voice is streamed to <strong>ElevenLabs</strong> to turn speech into
          text, and that text, with the names of your current budget items, is
          sent to <strong>Anthropic</strong> (Claude) to pick out the spends.
        </p>
        <p>
          AlloCat does not store your recording or the transcript. Only the
          spends you confirm by tapping Allocate or Create are saved, like any
          spend you log by hand. On Android, Voice log needs the microphone
          permission, which the app asks for the first time you use it.
        </p>
      </Section>

      <Section id="bill" title="Bill log">
        <p>
          Bill log reads a bill or a bank statement you choose to upload, or a
          photo you take. A bill photo is shrunk on your device (which also
          removes its location and camera details) and sent to{" "}
          <strong>Anthropic</strong> (Claude), with the names of your budget
          items, to read its lines. PDF and CSV files are opened on your device
          and only their text is sent; account, card, reference and phone
          numbers are cut to their last four digits and email addresses are
          removed before anything leaves your device. A scanned PDF with no
          text is sent as page images.
        </p>
        <p>
          If a statement PDF is locked, you type its password in the app. It is
          used on your device to open the file and is never stored or sent.
          AlloCat does not store your files or what was read from them; only the
          spends you confirm by tapping Allocate or Create are saved, with the
          date from the bill or statement.
        </p>
        <p>
          If you ask a question about a bill or statement you have read, your
          message and the lines on that review card are sent to Anthropic
          (Claude) to answer it. The conversation is not stored by AlloCat.
        </p>
      </Section>

      <Section id="payments" title="Premium, payments and founding members">
        <p>
          Budgeting, SMS tracking, wealth and everything else that is not AI is
          free. The AI features (chat, Voice log, Bill log and the AI-written
          insight and overspend notifications) are <strong>AlloCat
          Premium</strong>, a monthly or yearly subscription with a set number
          of AI credits, plus optional credit packs. Every account gets one small
          free try of each AI feature.
        </p>
        <p>
          Premium and credit packs are bought in the Android app through{" "}
          <strong>Google Play</strong>, which handles the payment; we never see
          your card, UPI or bank details. Purchases are processed by{" "}
          <strong>Adapty</strong>, which receives your AlloCat account ID and
          your purchase records from Google Play so we can confirm what you
          bought. From Adapty we keep your plan, when it started and ends,
          whether it renews, the credit packs you bought, and how many credits
          you have used each month and day.
        </p>
        <p>
          For Premium we keep: whether your account is Premium, who granted it
          and when; how many free tries you have used; and, per day, how many AI
          requests your account made and how many tokens (units of text) they
          used, so we can see what the AI costs to run. We do not keep the
          content of those requests for this. These records are deleted with
          your account.
        </p>
        <p>
          If you claim a <strong>founding-member</strong> spot, we record your
          account&apos;s email address, the date and the platform you claimed on
          (web, installed app or Android). We use this only to tell you when
          Premium launches and to apply founding-member pricing to your account.
          Claiming costs nothing and changes nothing about how the app works.
          The record is deleted with your account.
        </p>
      </Section>

      <Section id="notifications" title="Notifications">
        <p>
          With your permission, AlloCat sends local and push notifications - for
          example, when a new transaction needs categorizing or a budget nears its
          limit. To deliver push notifications we store a notification token for
          each device: on Android it comes from <strong>Google Firebase Cloud
          Messaging</strong>, and in a browser or installed web app from your
          browser&rsquo;s push service. The token identifies the device, not
          you, and the notification text passes through that service to reach
          your device. You can disable notifications in your device settings at
          any time.
        </p>
      </Section>

      <Section id="choices" title="Your choices and data deletion">
        <p>
          You can withdraw SMS or notification permission at any time in Android
          settings; the related features simply stop. On iPhone, delete the
          automation in the Shortcuts app or turn off iPhone auto-capture in
          AlloCat. You may permanently delete
          your account and all associated data in-app under{" "}
          <strong>Profile → Delete account</strong>, or by following the steps on
          our{" "}
          <Link href="/legal/delete-account">
            account-deletion page
          </Link>
          . Deleting the app also removes all locally stored data, including any
          raw SMS text.
        </p>
      </Section>

      <Section id="children" title="Children">
        <p>
          AlloCat is meant for adults and is not directed to anyone under 18. We
          do not knowingly collect data from children. If you believe a child
          has created an account, email us and we will delete it.
        </p>
      </Section>

      <Section id="changes" title="Changes">
        <p>
          We may update this policy; material changes will be reflected by the
          &ldquo;Last updated&rdquo; date above. Use of AlloCat is also governed
          by our <Link href="/legal/terms">Terms of Service</Link>.
        </p>
      </Section>

      <Section id="contact" title="Contact">
        <p>
          Questions about this policy or your data? Email{" "}
          <a href="mailto:innovationsoctane@gmail.com">
            innovationsoctane@gmail.com
          </a>
          .
        </p>
      </Section>

      <p className="section-footer doc-footnote">
        AlloCat · Octane Innovations
        <br />
        allocat.xyz/legal/privacy-policy
      </p>
    </main>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="section doc-section" id={id} aria-labelledby={`${id}-title`}>
      <div className="section-head">
        <h2 className="section-title" id={`${id}-title`}>
          {title}
        </h2>
      </div>
      <div className="prose">{children}</div>
    </section>
  );
}
