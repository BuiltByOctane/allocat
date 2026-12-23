import Link from "next/link";
import { DocHeader } from "@/components/doc/DocHeader";
import { Icon } from "@/components/ui/Icon";

export const metadata = {
  title: "Delete Your Account | AlloCat",
  description:
    "How to permanently delete your AlloCat account and all associated data.",
  alternates: { canonical: "https://allocat.xyz/legal/delete-account" },
};

const DELETE_MAILTO = "mailto:innovationsoctane@gmail.com?subject=Delete%20my%20AlloCat%20account";

export default function DeleteAccountPage() {
  return (
    <main className="page doc">
      <DocHeader />
      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title">Delete your account</h1>
        </div>
      </div>

      <section className="section" aria-labelledby="in-app">
        <h2 className="section-caption" id="in-app">
          In the app (fastest)
        </h2>
        <div className="card doc-intro">
          <span className="doc-intro-icon tone-red" aria-hidden="true">
            <Icon name="solar:trash-bin-trash-bold" />
          </span>
          <p className="prose">
            You can delete your account and all of your data directly from the app:
          </p>
        </div>
        <ol className="list" style={{ marginTop: 12 }}>
          <Step n={1}>Open AlloCat and sign in.</Step>
          <Step n={2}>
            Go to <strong>Profile</strong>.
          </Step>
          <Step n={3}>
            Scroll to the bottom and tap <strong>Delete account</strong>.
          </Step>
          <Step n={4} danger>
            Confirm <strong className="text-danger">Delete forever</strong>.
          </Step>
        </ol>
        <p className="callout callout--danger">
          <Icon name="solar:danger-triangle-linear" />
          <span>This is immediate and permanent - there is no recovery period.</span>
        </p>
      </section>

      <section className="section" aria-labelledby="by-email">
        <h2 className="section-caption" id="by-email">
          By email
        </h2>
        <ul className="list">
          <li>
            <a className="row" href={DELETE_MAILTO}>
              <span className="row-icon tone-mint" aria-hidden="true">
                <Icon name="solar:letter-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">innovationsoctane@gmail.com</span>
              </span>
              <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
            </a>
          </li>
        </ul>
        <p className="section-footer">
          If you can&rsquo;t access the app, email{" "}
          <a href={DELETE_MAILTO}>innovationsoctane@gmail.com</a>{" "}
          from the address on your account and ask us to delete it. We process
          these requests within 30 days.
        </p>
      </section>

      <section className="section" aria-labelledby="what-gets-deleted">
        <h2 className="section-caption" id="what-gets-deleted">
          What gets deleted
        </h2>
        <div className="card wipe-card">
          <ul className="wipe-grid" aria-hidden="true">
            <li><Icon name="solar:user-circle-linear" />Profile</li>
            <li><Icon name="solar:pie-chart-2-linear" />Budgets</li>
            <li><Icon name="solar:widget-4-linear" />Categories</li>
            <li><Icon name="solar:flag-linear" />Goals</li>
            <li><Icon name="solar:card-linear" />Debts</li>
            <li><Icon name="solar:safe-square-linear" />Assets</li>
            <li><Icon name="solar:graph-up-linear" />Net-worth snapshots</li>
            <li><Icon name="solar:history-linear" />Activity history</li>
            <li><Icon name="solar:shop-linear" />Merchant rules</li>
            <li><Icon name="solar:bill-list-linear" />Transactions</li>
          </ul>
          <div className="prose">
            <p>
              Deleting your account permanently removes everything associated with
              it: your profile, budgets, categories, goals, debts, assets,
              net-worth snapshots, activity history, learned merchant rules, and all
              extracted transaction records. Your authentication record is removed
              too.
            </p>
          </div>
          <div className="wipe-keep">
            <Icon name="solar:smartphone-2-linear" />
            <p>
              Any raw SMS text stays only on your device and is removed when you
              uninstall the app - it is never stored on our servers.
            </p>
          </div>
          <div className="prose">
            <p>
              Deletion is permanent and cannot be undone. We retain no copy after
              deletion except where required by law.
            </p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="privacy-title">
        <h2 className="section-caption" id="privacy-title">
          Privacy
        </h2>
        <ul className="list">
          <li>
            <Link className="row" href="/legal/privacy-policy">
              <span className="row-icon tone-gray" aria-hidden="true">
                <Icon name="solar:shield-check-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Privacy Policy</span>
              </span>
              <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
            </Link>
          </li>
        </ul>
        <p className="section-footer">
          For full details on what we collect and how we handle it, see our{" "}
          <Link href="/legal/privacy-policy">Privacy Policy</Link>.
        </p>
      </section>

      <p className="section-footer doc-footnote">
        AlloCat · Octane Innovations
        <br />
        allocat.xyz/legal/delete-account
      </p>
    </main>
  );
}

function Step({ n, danger, children }: { n: number; danger?: boolean; children: React.ReactNode }) {
  return (
    <li>
      <div className="row row--wrap">
        <span className={`row-icon row-icon--num ${danger ? "tone-red" : "tone-blue"}`} aria-hidden="true">
          {n}
        </span>
        <span className="row-body">
          <span className="row-title">{children}</span>
        </span>
      </div>
    </li>
  );
}
