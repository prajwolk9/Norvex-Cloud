"use client";

import LegalDoc, { type LegalSection } from "../components/LegalDoc";

const sections: LegalSection[] = [
  { id: "accept", heading: "1. Agreeing to these terms", paras: [
    "These terms apply when you visit or use the {company} platform. By creating an account or using the platform, you agree to them, together with our Privacy Policy, Code of Conduct and Contributor Policy. If you do not agree, please do not use the platform.",
  ] },
  { id: "account", heading: "2. Your account", bullets: [
    "You must be an adult, meaning 18 or over, or the age of majority where you live.",
    "Give accurate information and keep it up to date.",
    "Keep your password private. You are responsible for activity on your account, and you must not share it or let anyone else use it.",
    "Tell us promptly if you think someone else has accessed your account.",
  ] },
  { id: "nature", heading: "3. What the platform is", paras: [
    "The platform lets you build a talent profile, take training and assessments, and apply for projects. Joining the talent pool, applying to a project or completing training does not guarantee work, a project, or any income.",
    "Work on projects is independent, freelance and task-based. It is not employment unless a separate written agreement says so. Each project has its own instructions, and the Contributor Policy and Code of Conduct apply alongside these terms.",
  ] },
  { id: "use", heading: "4. Acceptable use", paras: ["When using the platform you must not:"], bullets: [
    "give false, misleading or copied information, including in assessments and trial tasks;",
    "submit guessed, fabricated, duplicated or low-effort work as if it were genuine;",
    "use automation, scripts or AI tools where a project or assessment forbids them;",
    "share, sell or copy project materials, client data or other people’s information;",
    "attempt to break, probe or overload the platform, or access data that is not yours;",
    "upload anything unlawful, harmful or that you do not have the right to share.",
  ] },
  { id: "content", heading: "5. The work and files you submit", paras: [
    "You must have the right to submit anything you upload. Work you produce for a project is delivered to the client for that project, and the rights in it are governed by the project’s documents and the Contributor Policy. Keep project information confidential unless told otherwise.",
  ] },
  { id: "evaluation", heading: "6. Assessments, ratings and selection", paras: [
    "We evaluate contributors through assessments, trial tasks, quality reviews and staff ratings. We decide, at our discretion, whom to invite to or enrol in a project. Not being chosen for one project does not stop you from applying to others.",
  ] },
  { id: "payment", heading: "7. Payment", paras: [
    "Rates, units and payment timing vary by project and are set out in the project documents. Payment is for valid work that meets the quality requirements. There is no fixed salary and no guaranteed earnings.",
  ] },
  { id: "suspend", heading: "8. Suspending or ending access", paras: [
    "We may suspend or end an account, or remove access to a project, if these terms, the Code of Conduct or the Contributor Policy are broken, or to protect the platform or other people. You may stop using the platform at any time and can ask us to close your account through the Contact page.",
  ] },
  { id: "availability", heading: "9. Availability and changes", paras: [
    "We work to keep the platform available but cannot promise it will always be uninterrupted or error-free. We may change or remove features, and we may update these terms. If we make an important change, we will update the date at the top and, where appropriate, tell you. Continuing to use the platform means you accept the updated terms.",
  ] },
  { id: "liability", heading: "10. Limits on our responsibility", paras: [
    "The platform is provided “as is”. To the extent the law allows, {company} is not responsible for indirect or consequential losses, or for losses that were not reasonably foreseeable. Nothing in these terms limits any responsibility that cannot be limited by law.",
  ] },
  { id: "law", heading: "11. Governing law", paras: [
    "These terms are governed by the laws that apply where {company} is established. Before going to court, we ask that you contact us first so we can try to resolve the issue.",
  ] },
  { id: "contact", heading: "12. Contact us", paras: ["Questions about these terms? Write to us through the Contact page or at {email}."] },
];

export default function Terms() {
  return (
    <LegalDoc
      eyebrow="Terms"
      title="Terms of Use"
      intro="The ground rules for using the platform, written to be read."
      updated="Last updated: 4 December 2026 (draft)"
      sections={sections}
    />
  );
}