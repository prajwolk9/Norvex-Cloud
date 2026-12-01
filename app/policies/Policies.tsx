"use client";

import InfoShell from "../components/InfoShell";

const summary = [
  ["Nature of engagement", "Independent, freelance, task-based and project-based work. It is not full-time employment, and participation in one project does not guarantee future work."],
  ["Professional commitment", "Generally 4–6 hours per day during an active assignment unless the project says otherwise. Accept only what you can complete accurately and on time."],
  ["Training & qualification", "Project briefing, training, then a trial task and quality review before onboarding. Not passing one trial does not disqualify you from other projects."],
  ["Quality & rework", "Quality is the primary requirement. Follow the current SOP, review your work and complete permitted rework on time."],
  ["Prohibited practices", "No guessed, copied, fabricated, duplicated or low-effort work. No sharing of accounts, and no unauthorized automation or AI where the project prohibits it."],
  ["Confidentiality", "Protect client data and credentials, and use project materials only for the authorized assignment."],
  ["Payment", "Rates and units vary by project. Payment is for valid, accepted work. There is no fixed salary or guaranteed earning."],
  ["Accountability & recognition", "A three-stage process for repeated or material concerns, and recognition for top performers. See the Code of Conduct."],
];
const docs = [
  ["Remote Freelancer Project Workflow", "Training, trial tasks, the work–QA–payment cycle, rework and the commitment period.", "/policies/Norvex-Cloud-Project-Workflow.pdf", "2 pages"],
  ["Contributor Code of Conduct", "The six standards and the progressive accountability process.", "/policies/Norvex-Cloud-Code-of-Conduct.pdf", "1 page"],
  ["Contributor Policy: Summary", "A short version of the External Data Operations Contributor Policy.", "/policies/Norvex-Cloud-Contributor-Policy-Summary.pdf", "6 pages"],
  ["Contributor Policy: Full version", "The complete External Data Operations Contributor Policy.", "/policies/Norvex-Cloud-Contributor-Policy-Full.pdf", "25 pages"],
];

export default function Policies() {
  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">Policies</span>
        <h1>Clear rules, fair process.</h1>
        <p>We believe contributors should know the standards before they join. Here is a summary of our contributor policy, with the full documents available to download.</p>
      </header>

      <section className="ip-section">
        <h2>Contributor policy at a glance</h2>
        <p className="ip-sub">Effective 13 September 2026. Each project&apos;s own SOP, freelancer agreement and written instructions apply alongside this policy, and where they differ, the project documents govern the assignment.</p>
        <div className="ip-grid">
          {summary.map(([title, body]) => (
            <article className="ip-card" key={title}><h3>{title}</h3><p>{body}</p></article>
          ))}
        </div>
      </section>

      <section className="ip-section">
        <h2>Downloads</h2>
        <div className="ip-downloads">
          {docs.map(([title, body, href, size]) => (
            <div className="ip-dl" key={href}>
              <span><strong>{title}</strong><small>{body} · PDF, {size}</small></span>
              <a style={{ color: "#ffffff" }} className="ip-btn" href={href} download>Download</a>
            </div>
          ))}
        </div>
      </section>

      <p className="ip-quiet">See also: <a href="/how-it-works" style={{ color: "#1179be", fontWeight: 700 }}>How it works</a> · <a href="/code-of-conduct" style={{ color: "#1179be", fontWeight: 700 }}>Code of Conduct</a></p>
    </InfoShell>
  );
}