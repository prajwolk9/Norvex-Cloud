"use client";

import InfoShell from "../components/InfoShell";

const standards = [
  ["Quality", "Accuracy and acceptance come first. Follow the current SOP, self-review your work, and correct permitted errors."],
  ["Deadlines", "Meet assigned deadlines and accept only work you can complete accurately and on time."],
  ["Communication", "Respond professionally and promptly. Raise questions instead of guessing and report delays or technical issues early."],
  ["Confidentiality", "Protect client data, project materials, credentials and confidential information. Use them only for authorized project work."],
  ["Integrity", "Never submit guessed, copied, fabricated, false, duplicated, incomplete, automated or low-effort work. Follow project rules on automation and AI assistance."],
  ["Accountability", "Repeated or material performance concerns are handled through a clear, progressive process."],
];
const process = [
  ["Personal / direct message", "Your Team Lead explains the concern, examples, the requirement, the expected improvement and the timeframe."],
  ["Formal email", "The issue and previous communication are documented, with the required improvement and possible consequences."],
  ["Final review & call", "A professional phone call reviews the concern. If termination is appropriate, project access and allocation are removed."],
];

export default function CodeOfConduct() {
  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">Code of Conduct</span>
        <h1>The standard for professional freelance data operations.</h1>
        <p>These six standards are what we expect from every contributor, and what you can expect us to hold ourselves to when giving feedback.</p>
      </header>

      <section className="ip-section">
        <div className="ip-grid">
          {standards.map(([title, body], i) => (
            <article className="ip-card" key={title}><span className="ip-num">{i + 1}</span><h3>{title}</h3><p>{body}</p></article>
          ))}
        </div>
      </section>

      <section className="ip-section">
        <h2>Progressive accountability</h2>
        <p className="ip-sub">If there is a concern about your work, you get a clear process and a fair chance to improve.</p>
        <div className="ip-steps3">
          {process.map(([title, body], i) => (
            <article className="ip-card" key={title}><span className="ip-tag">STEP {i + 1}</span><h3>{title}</h3><p>{body}</p></article>
          ))}
        </div>
        <div className="ip-callout info" style={{ marginTop: 16 }}>
          <strong>A warning is not automatic for every mistake.</strong> Frequency, severity, impact, training, clarity of instructions, previous feedback, improvement and overall performance are all considered. Serious violations may result in immediate removal or termination.
        </div>
      </section>

      <section className="ip-section">
        <h2>Recognition</h2>
        <p className="ip-sub">Top performers may receive recognition or benefits based on sustained quality, accepted output, consistency, reliability, deadlines, communication and SOP compliance. Rewards are discretionary and do not guarantee future work.</p>
        <div className="ip-callout info"><strong>Our standard:</strong> professionalism creates opportunity. Good work builds recognition and trust. Repeated poor performance leads to feedback, a warning, final review and, where appropriate, removal from the assignment.</div>
      </section>

      <section className="ip-section">
        <p className="ip-quiet">This Code of Conduct is read together with the applicable project SOP, freelancer agreement, confidentiality requirements, client rules and written project instructions. <a href="/policies" style={{ color: "#1179be", fontWeight: 700 }}>View all policies</a> · <a href="/how-it-works" style={{ color: "#1179be", fontWeight: 700 }}>How it works</a></p>
      </section>
    </InfoShell>
  );
}