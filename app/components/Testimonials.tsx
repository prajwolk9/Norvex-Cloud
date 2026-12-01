"use client";

import { useSiteLanguage } from "../useSiteLanguage";
import pages from "../../site/pages.json";
import "./public-content.css";

type L = { en: string; zh?: string };
type Testimonial = { quote: L; name: string; gender?: "male" | "female"; role?: L };

function Avatar({ gender }: { gender?: "male" | "female" }) {
  const female = gender === "female";
  const bg = female ? "#f3e8ff" : "#dff0ff";
  const skin = "#f2c9a5";
  const hair = female ? "#5b2a86" : "#0b1b46";
  const shirt = female ? "#a855f7" : "#1179be";
  return (
    <svg viewBox="0 0 80 80" className="tm-avatar" role="img" aria-label={female ? "Female contributor" : "Male contributor"}>
      <circle cx="40" cy="40" r="40" fill={bg} />
      {female && <path d="M20 48c-2-22 8-32 20-32s22 10 20 32c-3 6-6 8-8 8V36H28v20c-2 0-5-2-8-8z" fill={hair} />}
      <path d="M12 74c2-14 13-20 28-20s26 6 28 20a40 40 0 01-56 0z" fill={shirt} />
      <rect x="34" y="46" width="12" height="12" rx="4" fill={skin} />
      <circle cx="40" cy="34" r="13" fill={skin} />
      {female
        ? <path d="M27 33c0-10 7-15 14-15 7 0 12 5 12 14-5-1-11-5-14-9-2 5-7 9-12 10z" fill={hair} />
        : <path d="M27 33c-1-11 6-17 14-17s14 6 12 17c-3-5-7-8-13-8-6 0-10 3-13 8z" fill={hair} />}
      <circle cx="35" cy="36" r="1.6" fill="#0b1b46" /><circle cx="45" cy="36" r="1.6" fill="#0b1b46" />
      <path d="M36 42q4 3 8 0" fill="none" stroke="#0b1b46" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

// Seconds each card takes to travel past; higher is slower.
const SECONDS_PER_CARD = 11;

export default function Testimonials() {
  const { language } = useSiteLanguage("en");
  const zh = language === "zh";
  const t = (v?: L) => (v ? (zh && v.zh ? v.zh : v.en) : "");
  const items = pages.testimonials.items as Testimonial[];
  const n = items.length;
  if (n === 0) return null;

  // Repeat a few testimonials so one group is always wider than the screen, however many there are.
  const reps = Math.max(1, Math.ceil(6 / n));
  const group = Array.from({ length: reps }, () => items).flat();
  const duration = group.length * SECONDS_PER_CARD;

  const renderGroup = (hidden: boolean) => (
    <ul className="tm-group" aria-hidden={hidden || undefined}>
      {group.map((i, k) => (
        <li className="tm-item" key={`${i.name}-${k}`}>
          <figure>
            <blockquote className={`tm-bubble ${i.gender === "female" ? "is-female" : "is-male"}`}>
              <span className="tm-q" aria-hidden="true">“</span>
              {t(i.quote)}
            </blockquote>
            <figcaption className={`tm-person ${i.gender === "female" ? "is-female" : "is-male"}`}>
              <Avatar gender={i.gender} />
              <span><strong>{i.name}</strong>{i.role ? <small>{t(i.role)}</small> : null}</span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="about-section" id="testimonials" style={{ scrollMarginTop: 96 }}>
      <h2>{zh ? pages.testimonials.title.zh : pages.testimonials.title.en}</h2>
      <p className="about-lead">{zh ? pages.testimonials.intro.zh : pages.testimonials.intro.en}</p>

      <div className="tm-marquee" role="region" aria-label={zh ? "用户评价" : "Testimonials"}>
        <div className="tm-lane" style={{ animationDuration: `${duration}s` }}>
          {renderGroup(false)}
          {renderGroup(true)}
        </div>
      </div>

      <p className="tm-note" style={{ marginTop: 16 }}>
        {zh ? "个人经历因人而异，不保证收入。" : "Individual experiences vary. Earnings are not guaranteed, and payment follows each project's work, quality check and payment cycle."}{" "}
        <a href="/how-it-works">{zh ? "了解工作流程" : "See how it works"}</a>
      </p>
    </section>
  );
}