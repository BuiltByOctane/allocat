import Link from "next/link";
import type { ReactNode } from "react";
import { DocHeader } from "@/components/doc/DocHeader";
import { BrandMark } from "@/components/brand/Brand";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import {
  IOS_GUIDE_PATH,
  IOS_KEYWORDS,
  IOS_SHORTCUT_NAME,
  IOS_SHORTCUT_URL,
} from "@/lib/shortcut/config";

/**
 * Public, step-by-step guide for iPhone SMS auto-capture via a Shortcuts
 * "Message" automation. Read on the phone while doing the setup, so it is a
 * single narrow column. Steps carry a "what you should see" panel — a drawn
 * stand-in for the iOS screen until real screenshots are added.
 * Styles: app/kit/screens/doc.css + guide.css.
 */

const SETUP_HREF = "/sms?setup=ios";

/* ── Building blocks ─────────────────────────────────────────────────────── */

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <article className="card step" id={`step-${n}`} aria-labelledby={`step-${n}-title`}>
      <div className="step-head">
        <span className="step-num" aria-hidden="true">
          {n}
        </span>
        <h3 className="step-title" id={`step-${n}-title`}>
          <span className="step-kicker">Step {n}</span>
          {title}
        </h3>
      </div>
      {children}
    </article>
  );
}

function Callout({
  tone,
  icon,
  children,
}: {
  tone?: "warning";
  icon: SolarIconName;
  children: ReactNode;
}) {
  return (
    <div className={tone ? `callout callout--${tone}` : "callout"}>
      <Icon name={icon} />
      <p>{children}</p>
    </div>
  );
}

/** A drawn iOS settings list — "what you should see" for a step. */
function Screen({
  title,
  action,
  caption,
  rows,
}: {
  title: string;
  action: string;
  caption: string;
  rows: Array<{ label: string; value?: string; highlight?: boolean; on?: boolean; strong?: boolean }>;
}) {
  return (
    <figure className="shot">
      <div className="shot-frame">
        <div className="shot-bar" aria-hidden="true">
          <span>{title}</span>
          <span className="shot-bar-action">{action}</span>
        </div>
        <ul className="ios-rows">
          {rows.map((r) => (
            <li key={r.label}>
              <span className={r.strong ? "is-strong" : undefined}>{r.label}</span>
              {r.on !== undefined ? (
                <span className={`ios-toggle${r.on ? " is-on" : ""}`} role="img" aria-label={r.on ? "on" : "off"} />
              ) : r.value ? (
                <span className={`ios-value${r.highlight ? " ios-value--key" : ""}`}>{r.value}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      <figcaption>
        <Icon name="solar:eye-linear" />
        {caption}
      </figcaption>
    </figure>
  );
}

/** A drawn iOS notification banner. */
function Banner({ app, text, caption }: { app: string; text: string; caption: string }) {
  return (
    <figure className="shot">
      <div className="shot-banner">
        <span className="shot-banner-icon" aria-hidden="true">
          <BrandMark title="" />
        </span>
        <div className="shot-banner-text">
          <strong>{app}</strong>
          <span>{text}</span>
        </div>
        <time>now</time>
      </div>
      <figcaption>
        <Icon name="solar:eye-linear" />
        {caption}
      </figcaption>
    </figure>
  );
}

function Faq({ q, open, children }: { q: string; open?: boolean; children: ReactNode }) {
  return (
    <li>
      <details className="faq" open={open}>
        <summary className="row row--wrap">
          <span className="row-body">
            <span className="row-title">{q}</span>
          </span>
          <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
        </summary>
        <div className="prose disclosure-body">{children}</div>
      </details>
    </li>
  );
}

function NeedRow({ icon, tone, children }: { icon: SolarIconName; tone: string; children: ReactNode }) {
  return (
    <li>
      <div className="row row--wrap">
        <span className={`row-icon tone-${tone}`} aria-hidden="true">
          <Icon name={icon} />
        </span>
        <span className="row-body">
          <span className="row-title">{children}</span>
        </span>
      </div>
    </li>
  );
}

function PrivacyRow({ icon, tone, title, children }: { icon: SolarIconName; tone: string; title: string; children: ReactNode }) {
  return (
    <li>
      <div className="row row--wrap">
        <span className={`row-icon tone-${tone}`} aria-hidden="true">
          <Icon name={icon} />
        </span>
        <span className="row-body">
          <span className="row-title row-title--strong">{title}</span>
          <span className="row-subtitle">{children}</span>
        </span>
      </div>
    </li>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

export function IphoneSmsGuide() {
  return (
    <main className="page doc">
      <DocHeader backHref="/sms" />
      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title">iPhone auto-capture</h1>
        </div>
      </div>

      {/* Header */}
      <section className="section" aria-labelledby="guide-title">
        <div className="card card--hero doc-intro">
          <span className="doc-intro-icon" aria-hidden="true">
            <Icon name="solar:chat-round-money-bold" />
          </span>
          <h2 className="section-title" id="guide-title">
            Log spends from bank SMS automatically on iPhone
          </h2>
          <p className="prose">
            iPhone apps aren&apos;t allowed to read your messages, but Apple&apos;s own Shortcuts app can. You set up a
            small automation once: when a bank SMS arrives, it hands the text to AlloCat, which picks out the amount
            and merchant and logs the spend. The message itself is not stored.
          </p>
          <div className="chip-wrap">
            <span className="chip chip--neutral">
              <Icon name="solar:stopwatch-linear" />
              About 3 minutes
            </span>
            <span className="chip chip--neutral">
              <Icon name="solar:repeat-one-linear" />
              One time
            </span>
            <span className="chip chip--neutral">
              <Icon name="solar:list-check-linear" />7 steps
            </span>
          </div>
        </div>
      </section>

      {/* You'll need */}
      <section className="section" aria-labelledby="needs-title">
        <h2 className="section-caption" id="needs-title">
          You&apos;ll need
        </h2>
        <ul className="list">
          <NeedRow icon="solar:smartphone-2-bold" tone="green">
            An iPhone on iOS 17 or later
          </NeedRow>
          <NeedRow icon="solar:layers-minimalistic-bold" tone="indigo">
            The Shortcuts app (already on your iPhone)
          </NeedRow>
          <NeedRow icon="solar:home-smile-bold" tone="blue">
            AlloCat added to your Home Screen and signed in
          </NeedRow>
          <NeedRow icon="solar:chat-round-money-bold" tone="orange">
            One recent bank debit SMS, to check its wording
          </NeedRow>
        </ul>
        <p className="section-footer">About 3 minutes, one time.</p>
      </section>

      <section className="section" aria-labelledby="setup-title">
        <div className="section-head">
          <h2 className="section-title" id="setup-title">
            Setup
          </h2>
        </div>

        <Step n={1} title="Get your AlloCat key">
          <div className="prose">
            <p>Open AlloCat and follow this path. The key is copied for you.</p>
          </div>
          <div
            className="step-path"
            aria-label="Profile, SMS Transactions, iPhone auto-capture, Create & copy my key"
          >
            <span className="chip">Profile</span>
            <Icon name="solar:alt-arrow-right-linear" />
            <span className="chip">SMS Transactions</span>
            <Icon name="solar:alt-arrow-right-linear" />
            <span className="chip">iPhone auto-capture</span>
            <Icon name="solar:alt-arrow-right-linear" />
            <span className="chip chip--brand">Create &amp; copy my key</span>
          </div>
          <Link className="btn btn--primary" href={SETUP_HREF}>
            <Icon name="solar:key-minimalistic-linear" />
            Open setup in AlloCat
          </Link>
          <Callout icon="solar:key-minimalistic-linear">
            Your key is like a private mailbox slot: it lets your bank messages <b>into</b> your AlloCat account and
            can&apos;t read anything. Don&apos;t share it. You can switch it off or make a new one any time from the
            same screen.
          </Callout>
        </Step>

        <Step n={2} title="Add the shortcut and paste your key">
          {IOS_SHORTCUT_URL ? (
            <a className="btn btn--tinted" href={IOS_SHORTCUT_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="solar:download-minimalistic-linear" />
              Get the “{IOS_SHORTCUT_NAME}” shortcut
            </a>
          ) : (
            <Callout icon="solar:info-circle-linear">The shortcut link will appear here once it is published.</Callout>
          )}
          <ol className="num-list prose">
            <li>
              Tap <b>Add Shortcut</b>.
            </li>
            <li>
              In Shortcuts → <b>My Shortcuts</b>, tap <b>•••</b> on “{IOS_SHORTCUT_NAME}”.
            </li>
            <li>
              Tap the text <b className="mono">PASTE-YOUR-ALLOCAT-KEY-HERE</b>, select all, then <b>Paste</b>.
            </li>
            <li>
              Tap <b>Done</b>.
            </li>
          </ol>
          <Screen
            title={IOS_SHORTCUT_NAME}
            action="Done"
            caption="What you should see: your key in the first action instead of the placeholder."
            rows={[
              { label: "Text", value: "alc_…your key…", strong: true, highlight: true },
              { label: "Get contents of", value: "allocat.xyz/api/shortcut/sms" },
              { label: "If notify has any value", value: "Show notification" },
            ]}
          />
        </Step>

        <Step n={3} title="Test it once">
          <div className="prose">
            <p>
              In <b>My Shortcuts</b>, tap “{IOS_SHORTCUT_NAME}” to run it. When iOS asks to let it connect to{" "}
              <b>allocat.xyz</b>, tap <b>Always Allow</b>.
            </p>
            <p>
              You should see <b>“✅ AlloCat is connected”</b>, and the setup card in AlloCat turns green. Doing this
              now stops iOS from pausing your automation later to ask permission.
            </p>
          </div>
          <Banner
            app={IOS_SHORTCUT_NAME}
            text="✅ AlloCat is connected"
            caption="What you should see after tapping Always Allow."
          />
        </Step>

        <Step n={4} title="Turn on AlloCat notifications">
          <div className="prose">
            <p>So tapping a spend notification opens AlloCat right at that transaction:</p>
          </div>
          <ol className="num-list prose">
            <li>
              In Safari, open allocat.xyz, tap <b>Share</b> → <b>Add to Home Screen</b>.
            </li>
            <li>Open AlloCat from the Home Screen icon (not from Safari).</li>
            <li>
              Go to <b>Profile</b> → <b>SMS Transactions</b> → <b>iPhone auto-capture</b> → tap{" "}
              <b>Turn on notifications</b> → <b>Allow</b>.
            </li>
          </ol>
          <Callout icon="solar:info-circle-linear">
            Skipping this still works: the shortcut shows its own notification instead, but tapping that one opens
            the Shortcuts app, not AlloCat.
          </Callout>
        </Step>

        <Step n={5} title="Create the automation">
          <ol className="num-list prose">
            <li>
              Open Shortcuts → <b>Automation</b> tab → <b>+</b>.
            </li>
            <li>
              Choose <b>Message</b>.
            </li>
            <li>
              Tap <b>Message Contains</b> and type <b>{IOS_KEYWORDS[0].word}</b>. Leave Sender empty.
            </li>
            <li>
              Choose <b>Run Immediately</b>, and turn <b>Notify When Run</b> off.
            </li>
            <li>
              Tap <b>Next</b> and pick “{IOS_SHORTCUT_NAME}”.
            </li>
          </ol>
          <Screen
            title="New Automation"
            action="Next"
            caption="What you should see before tapping Next."
            rows={[
              { label: "When I get a message", strong: true },
              { label: "Sender", value: "Any" },
              { label: "Message Contains", value: IOS_KEYWORDS[0].word, highlight: true },
              { label: "Run Immediately", on: true },
              { label: "Notify When Run", on: false },
            ]}
          />
          <Callout tone="warning" icon="solar:danger-triangle-linear">
            <b>Don&apos;t use the Sender filter.</b> Banks send from IDs like VM-HDFCBK, and iOS often fails to match
            them, so the automation silently never runs. Use <b>Message Contains</b> only.
          </Callout>
          <Callout icon="solar:bolt-linear">
            “Run Immediately” is what makes it automatic. With “Run After Confirmation” you would have to tap a banner
            for every spend.
          </Callout>
        </Step>

        <Step n={6} title="Add a second keyword">
          <div className="prose">
            <p>
              Each automation matches one word. Repeat Step 5 with <b>{IOS_KEYWORDS[1].word}</b> so card spends are
              caught too.
            </p>
          </div>
          <ul className="keyword-list" aria-label="Keywords and what they catch">
            {IOS_KEYWORDS.map((k) => (
              <li key={k.word}>
                <span className="keyword">{k.word}</span>
                <span className="keyword-note">{k.note}</span>
              </li>
            ))}
            <li>
              <span className="keyword">Rs / INR</span>
              <span className="keyword-note">
                Catch-all if your bank uses other words. Runs more often; AlloCat quietly ignores anything that
                isn&apos;t a spend.
              </span>
            </li>
          </ul>
          <Callout icon="solar:lightbulb-linear">
            Tip: open a real debit SMS from your bank and pick a word that is always in it but never in your chats.
          </Callout>
        </Step>

        <Step n={7} title="Check it works">
          <Banner app="AlloCat" text="🐾 ₹240 at Swiggy" caption="What you should see on your next payment." />
          <div className="prose">
            <p>
              On your next payment you&apos;ll get a notification like <b>“🐾 ₹240 at Swiggy”</b>. Open AlloCat and
              it&apos;s waiting under <b>Profile → SMS Transactions → Pending</b>. Once you allocate a merchant,
              AlloCat remembers it and files that merchant&apos;s future spends on its own (“🐾 ₹240 at Swiggy →
              Food”).
            </p>
            <p>
              The setup card in AlloCat shows when the last spend came in, so you can always tell it&apos;s still
              working.
            </p>
          </div>
        </Step>
      </section>

      {/* Troubleshooting */}
      <section className="section" aria-labelledby="troubleshooting">
        <h2 className="section-caption" id="troubleshooting">
          Troubleshooting
        </h2>
        <ul className="list list--flush faq-list">
          <Faq q="Nothing happens when a bank SMS arrives">
            <p>Open Shortcuts → Automation and check the automation is there and switched on.</p>
            <p>
              Open it and make sure it still says <b>Run Immediately</b> — some iOS updates switch automations back
              to “Run After Confirmation”.
            </p>
            <p>Check the keyword really appears in your bank&apos;s SMS (spelling matters).</p>
          </Faq>
          <Faq q="The shortcut ran but nothing shows in AlloCat">
            <p>
              Run “{IOS_SHORTCUT_NAME}” by hand. If it says your key no longer works, make a new key in AlloCat and
              paste it into the shortcut (Step 2).
            </p>
            <p>If it says to paste your key, the placeholder text is still in the shortcut.</p>
            <p>The phone needs internet when the SMS arrives.</p>
          </Faq>
          <Faq q="It runs for every message">
            <p>
              The keyword is too common. Use a longer phrase copied from a real bank SMS, such as “debited from”.
            </p>
          </Faq>
          <Faq q="Some payments are missed">
            <p>
              Low Power Mode and Focus modes can delay automations. Adding the second keyword (Step 6) catches banks
              that word things differently.
            </p>
            <p>You can always add a missed spend by hand in AlloCat.</p>
          </Faq>
          <Faq q={`“${IOS_SHORTCUT_NAME}” isn't in the list when creating the automation`}>
            <p>The shortcut wasn&apos;t added yet — go back to Step 2.</p>
          </Faq>
          <Faq q="I added the shortcut again and it stopped working">
            <p>
              Re-adding the shortcut creates a new copy and your automation keeps pointing at the old one (or gets
              switched off). Open the automation, pick the new copy, and switch it on. To change your key, edit the
              existing shortcut instead of adding it again.
            </p>
          </Faq>
          <Faq q="How do I stop it?">
            <p>
              Delete the automations in Shortcuts → Automation, and tap <b>Turn off</b> on the iPhone auto-capture
              card in AlloCat. That switches the key off immediately.
            </p>
          </Faq>
        </ul>
      </section>

      {/* Privacy */}
      <section className="section" aria-labelledby="privacy">
        <h2 className="section-caption" id="privacy">
          Your privacy
        </h2>
        <ul className="list">
          <PrivacyRow icon="solar:upload-minimalistic-bold" tone="blue" title="Sent">
            Only the text of messages that match your keyword.
          </PrivacyRow>
          <PrivacyRow icon="solar:database-bold" tone="indigo" title="Kept">
            The amount, merchant, time, and one-way hashes used to avoid duplicates.
          </PrivacyRow>
          <PrivacyRow icon="solar:shield-check-bold" tone="green" title="Not kept">
            The message itself. It is read once to find the spend and then discarded.
          </PrivacyRow>
        </ul>
        <ul className="list">
          <li>
            <Link className="row" href="/legal/privacy-policy">
              <span className="row-icon tone-gray" aria-hidden="true">
                <Icon name="solar:shield-check-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Details in our privacy policy</span>
              </span>
              <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
            </Link>
          </li>
        </ul>
      </section>

      <p className="section-footer doc-footnote">allocat.xyz{IOS_GUIDE_PATH}</p>
    </main>
  );
}
