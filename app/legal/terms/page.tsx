import Link from "next/link";
import { DocHeader } from "@/components/doc/DocHeader";
import { Icon } from "@/components/ui/Icon";

export const metadata = {
  title: "Terms of Service | AlloCat",
  description: "The terms for using AlloCat, including AlloCat Premium subscriptions and AI credits.",
  alternates: { canonical: "https://allocat.xyz/legal/terms" },
};

const UPDATED = "24 December 2026";

export default function TermsPage() {
  return (
    <main className="page doc" id="top">
      <DocHeader />
      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title">Terms of Service</h1>
        </div>
      </div>

      <section className="section" aria-labelledby="summary-title">
        <div className="card card--hero doc-intro">
          <span className="doc-intro-icon" aria-hidden="true">
            <Icon name="solar:document-text-bold" />
          </span>
          <h2 className="section-title" id="summary-title">
            Summary
          </h2>
          <p className="prose">
            AlloCat is a personal-finance app operated by Octane Innovations.
            Budgeting and everything else that is not AI is free. The AI features
            are part of AlloCat Premium, a subscription bought through Google Play
            that renews until you cancel it. AlloCat helps you plan and track your
            money; it is not a bank and does not give financial advice. By using
            AlloCat you agree to these terms and to our{" "}
            <Link href="/legal/privacy-policy">Privacy Policy</Link>.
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
        <nav className="chip-wrap" aria-label="Terms sections">
          <a className="chip-filter" href="#account">Your account</a>
          <a className="chip-filter" href="#service">What AlloCat is</a>
          <a className="chip-filter" href="#ai">AI features</a>
          <a className="chip-filter" href="#premium">Premium</a>
          <a className="chip-filter" href="#credits">Credits</a>
          <a className="chip-filter" href="#billing">Billing and refunds</a>
          <a className="chip-filter" href="#use">Acceptable use</a>
          <a className="chip-filter" href="#data">Your data</a>
          <a className="chip-filter" href="#third-parties">Other services</a>
          <a className="chip-filter" href="#changes-service">Changes</a>
          <a className="chip-filter" href="#ending">Ending</a>
          <a className="chip-filter" href="#liability">Liability</a>
          <a className="chip-filter" href="#law">Law</a>
          <a className="chip-filter" href="#contact">Contact</a>
        </nav>
      </section>

      <Section id="account" title="Your account">
        <ul className="bullets">
          <li>You must be at least 18 years old to use AlloCat.</li>
          <li>
            An account is for one person. Give a real email address and keep
            your sign-in secure; you are responsible for what happens in your
            account.
          </li>
          <li>
            You can delete your account at any time under{" "}
            <strong>Profile → Delete account</strong>, or by following our{" "}
            <Link href="/legal/delete-account">account-deletion page</Link>.
          </li>
        </ul>
      </Section>

      <Section id="service" title="What AlloCat is, and is not">
        <p>
          AlloCat helps you set a budget, log what you spend and keep track of
          your goals, debts and net worth. It is not a bank, a payment service,
          an investment adviser or a tax adviser. It does not move money and it
          never has access to your bank accounts.
        </p>
        <p>
          Spends read from SMS, voice, bills or statements are read
          automatically and can be wrong or missed. Check the numbers that
          matter to you. Decisions about your money are yours.
        </p>
      </Section>

      <Section id="ai" title="AI features">
        <p>
          The AI chat, Voice log, Bill log, Budget planning and AI-written
          insights are produced by AI models. Their answers and suggestions can
          be incomplete or wrong, and they are not financial, investment, legal
          or tax advice. AI changes to your budget are applied only when you tap
          Apply, and logged spends only when you tap Allocate or Create, so you
          stay in control of what is saved. How AI requests use your data is
          described in our{" "}
          <Link href="/legal/privacy-policy#ai">Privacy Policy</Link>.
        </p>
      </Section>

      <Section id="premium" title="AlloCat Premium">
        <ul className="bullets">
          <li>
            Premium is a monthly or yearly subscription bought in the AlloCat
            Android app through <strong>Google Play</strong>. The price, any
            introductory or founding-member offer, and how long the offer lasts
            are shown on the purchase screen before you pay.
          </li>
          <li>
            <strong>Premium renews automatically</strong> at the end of each
            month or year at the regular price shown when you bought it, until
            you cancel. When an introductory or founding-member offer ends, the
            regular price applies from the next renewal.
          </li>
          <li>
            You can cancel at any time in Google Play (Payments and
            subscriptions → Subscriptions). Cancelling stops the next renewal;
            Premium stays active until the end of the period you have paid for.
            Uninstalling the app or deleting your account does not cancel a
            Google Play subscription.
          </li>
          <li>
            Every account gets one small free try of each AI feature. Free tries
            are not a subscription and do not renew.
          </li>
          <li>
            If we change the price of Premium, Google Play tells you before the
            new price applies, and you can cancel before it does.
          </li>
        </ul>
      </Section>

      <Section id="credits" title="AI credits">
        <ul className="bullets">
          <li>
            Each AI action uses credits. Premium includes a set number of
            credits every month, with a daily limit; the current amounts and what
            each action costs are shown in the app.
          </li>
          <li>
            Included credits are counted per credit month, starting on the day
            your Premium first began. Unused included credits do not carry over
            to the next month.
          </li>
          <li>
            Credit packs are one-time purchases for Premium members. Pack credits
            do not expire, are used after your included credits and are not
            limited by day. They can be used while you have Premium.
          </li>
          <li>
            When an AI request fails on our side, the credits it used are given
            back.
          </li>
          <li>
            Credits have no cash value, cannot be transferred to another account
            and cannot be exchanged for money.
          </li>
        </ul>
      </Section>

      <Section id="billing" title="Billing and refunds">
        <p>
          Google Play takes the payment and handles billing; we never see your
          card, UPI or bank details. Refunds are handled under{" "}
          <a href="https://support.google.com/googleplay/answer/2479637" target="_blank" rel="noreferrer">
            Google Play&rsquo;s refund policy
          </a>
          . If something went wrong with a purchase, email us and we will help.
          Nothing in these terms limits any right you have under consumer law.
        </p>
      </Section>

      <Section id="use" title="Acceptable use">
        <p>Please do not:</p>
        <ul className="bullets">
          <li>use AlloCat for anything illegal, or to track someone else&rsquo;s money without their permission;</li>
          <li>
            try to get around Premium, free tries, credit or rate limits, or use
            several accounts to do so;
          </li>
          <li>
            access AlloCat with bots or scripts, overload it, probe it for
            weaknesses without our permission, or try to read other users&rsquo;
            data;
          </li>
          <li>
            use the AI features to try to extract their instructions, or for
            things unrelated to your own finances;
          </li>
          <li>copy, resell or reverse engineer the app.</li>
        </ul>
      </Section>

      <Section id="data" title="Your data">
        <p>
          The budgets, spends and other data you put into AlloCat are yours. You
          let us store and process them only to run AlloCat for you, as
          described in our <Link href="/legal/privacy-policy">Privacy Policy</Link>
          . We do not sell your data.
        </p>
      </Section>

      <Section id="third-parties" title="Other services">
        <p>
          AlloCat relies on other services, including Google Play for
          purchases, Adapty to confirm them, Anthropic and ElevenLabs for AI,
          and Supabase and Vercel to host the app. Your use of Google Play is
          also governed by Google&rsquo;s own terms.
        </p>
      </Section>

      <Section id="changes-service" title="Changes to AlloCat">
        <p>
          AlloCat is still growing. We may add, change or remove features, and
          we may pause a feature for a while if it is not working properly. If a
          change takes away something you have paid for, we will tell you and
          work out a fair solution, such as a refund for the unused part.
        </p>
      </Section>

      <Section id="ending" title="Ending your use">
        <p>
          You can stop using AlloCat and delete your account at any time. We
          may suspend or close an account that breaks these terms, abuses the
          service or puts other users at risk. Where we can, we will tell you
          why first.
        </p>
      </Section>

      <Section id="liability" title="Disclaimers and liability">
        <p>
          AlloCat is provided as it is and as available. We work to keep it
          accurate and running, but we cannot promise it will always be free of
          errors or interruptions. To the extent the law allows, we are not
          liable for indirect or consequential losses, or for decisions you make
          based on what the app or its AI shows, and our total liability to you
          is limited to the amount you paid us for AlloCat in the 12 months
          before the claim.
        </p>
      </Section>

      <Section id="law" title="Governing law">
        <p>
          These terms are governed by the laws of India. If a dispute comes up,
          please email us first; most problems can be solved that way.
        </p>
      </Section>

      <Section id="terms-changes" title="Changes to these terms">
        <p>
          We may update these terms. Material changes will be reflected by the
          &ldquo;Last updated&rdquo; date above, and for significant changes we
          will tell you in the app. Using AlloCat after a change means you
          accept the new terms.
        </p>
      </Section>

      <Section id="contact" title="Contact">
        <p>
          Questions about these terms? Email{" "}
          <a href="mailto:innovationsoctane@gmail.com">innovationsoctane@gmail.com</a>.
        </p>
      </Section>

      <p className="section-footer doc-footnote">
        AlloCat · Octane Innovations
        <br />
        allocat.xyz/legal/terms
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
