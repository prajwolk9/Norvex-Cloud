"use client";

import LegalDoc, { type LegalSection } from "../components/LegalDoc";

const sections: LegalSection[] = [
  { id: "who", heading: "1. Who we are", paras: [
    "{company} (“we”, “us”) runs this platform, where people create a talent profile, take part in training and assessments, and apply for data collection and data annotation projects.",
    "This policy explains what personal information we collect, why we use it, who can see it and what choices you have. You can reach us at {email}, or through the Contact page.",
  ] },
  { id: "collect", heading: "2. What we collect", paras: ["We collect only what the platform needs to work. Depending on how you use it, this includes:"], bullets: [
    "Account details: your name, email address and password. Your password is stored in a scrambled (hashed) form, never in plain text.",
    "Your talent profile: country, city, time zone, languages and proficiency, device, experience, availability, education, work history, skills, work preferences and any highlights you choose to add.",
    "Applications: the projects you apply to or show interest in.",
    "Training and assessment data: your answers, trial-task results, scores, and files you upload as part of an assessment.",
    "Contributor ratings: after you take part in a project, our staff may score your work and add private notes (see section 6).",
    "Messages: what you write to us through the Contact form, including your name and email.",
    "Technical and security data: a sign-in session, your language setting, security logs of important actions on the platform, and counters that limit repeated requests.",
  ] },
  { id: "use", heading: "3. Why we use your information", bullets: [
    "To create and manage your account and let you sign in securely.",
    "To evaluate your skills and match you with suitable projects, including future ones.",
    "To train you, review your work for quality, and administer payment and project records.",
    "To answer your questions and support requests.",
    "To keep the platform secure, prevent misuse and meet our legal obligations.",
  ], after: ["We do not sell your personal information, and we do not use it for advertising."] },
  { id: "share", heading: "4. Who can see your information", bullets: [
    "Our staff: administrators and managers can see applications, profiles and ratings. Reviewers can see only the work they review. Contributors cannot see other people’s information.",
    "Project clients: the work you submit is delivered to the client as part of the project. We do not give clients your private profile or ratings unless the project requires it and you have been told.",
    "Service providers: companies that host our servers and deliver our emails, who may handle data only to provide those services for us.",
    "Authorities: when the law requires it.",
  ] },
  { id: "cookies", heading: "5. Cookies and similar technology", paras: [
    "We use only what is needed to run the platform: a secure sign-in cookie that keeps you logged in for a limited time, and a small setting that remembers your language. We do not use advertising or tracking cookies, and we do not run third-party analytics.",
  ] },
  { id: "ratings", heading: "6. Ratings and how they are used", paras: [
    "After a project, our staff may rate your work on criteria such as quality, accuracy, reliability and communication, and may add a private note. We use these ratings to understand your performance and to decide whom to invite to future projects.",
    "Ratings are internal and are not shown to contributors. They are a human judgement and are not an automated decision about you. If you think something is wrong, contact us and we will review it.",
  ] },
  { id: "security", heading: "7. How we protect your information", bullets: [
    "Passwords and sign-in tokens are stored hashed.",
    "Access to data depends on a person’s role, and important actions are logged.",
    "The live site is served over an encrypted (HTTPS) connection, and we keep backups.",
  ], after: ["No system is perfectly secure, so please use a strong, unique password and never share it."] },
  { id: "keep", heading: "8. How long we keep it", paras: [
    "We keep your information while your account is active and for as long as needed for the purposes above, including project, payment and quality records, resolving disputes and meeting legal requirements. When information is no longer needed, we delete it or make it anonymous.",
  ] },
  { id: "rights", heading: "9. Your choices and rights", bullets: [
    "See and update: you can view and edit your profile at any time after signing in.",
    "Ask for a copy: you may ask what information we hold about you.",
    "Ask for correction or deletion: contact us and we will help. We may need to keep certain records, for example work that is awaiting payment, or where the law requires it.",
    "Withdraw consent: you can withdraw your consent to processing by contacting us, although we may then be unable to consider you for projects.",
  ], after: ["To use any of these, write to us through the Contact page or at {email}. We may ask you to confirm your identity first."] },
  { id: "age", heading: "10. Age", paras: ["The platform is meant for adults, meaning people aged 18 or over, or the age of majority where they live. If you believe a child has given us information, please contact us and we will remove it."] },
  { id: "where", heading: "11. Where your data is stored", paras: ["Your information is stored on the servers we use to run the platform. If those servers are in a different country from yours, we take reasonable steps to protect your information wherever it is handled."] },
  { id: "changes", heading: "12. Changes to this policy", paras: ["We may update this policy. When we make an important change, we will update the date at the top and, where appropriate, tell you."] },
  { id: "contact", heading: "13. Contact us", paras: ["Questions about this policy or your information? Write to us through the Contact page or at {email}."] },
];

export default function Privacy() {
  return (
    <LegalDoc
      eyebrow="Privacy"
      title="Privacy Policy"
      intro="We take care of the information you trust us with. Here is what we collect, why, and the choices you have."
      updated="Last updated: 4 December 2026 (draft)"
      sections={sections}
    />
  );
}