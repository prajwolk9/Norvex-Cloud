"use client";

import InfoShell from "./InfoShell";
import { useSiteBrand } from "../SiteBrandProvider";
import "./legal.css";

export type LegalSection = { id: string; heading: string; paras?: string[]; bullets?: string[]; after?: string[] };

/** Set to false once a qualified reviewer has approved the texts. */
const DRAFT_NOTICE = true;

export default function LegalDoc({ eyebrow, title, intro, updated, sections }: {
  eyebrow: string; title: string; intro: string; updated: string; sections: LegalSection[];
}) {
  const brand = useSiteBrand();
  const fill = (s: string) => s.replaceAll("{email}", brand.supportEmail || "").replaceAll("{company}", brand.company || brand.name);
  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{fill(intro)}</p>
      </header>
      <div className="lg-doc">
        {DRAFT_NOTICE && (
          <p className="lg-draft" role="note"><strong>Draft.</strong> This document is awaiting review by a qualified adviser and may change before launch.</p>
        )}
        <p className="lg-updated">{updated}</p>
        <nav className="lg-toc" aria-label="Contents">
          <strong>Contents</strong>
          <ol>{sections.map(s => <li key={s.id}><a href={`#${s.id}`}>{s.heading}</a></li>)}</ol>
        </nav>
        {sections.map(s => (
          <section key={s.id} id={s.id}>
            <h2>{s.heading}</h2>
            {s.paras?.map((p, i) => <p key={i}>{fill(p)}</p>)}
            {s.bullets && <ul>{s.bullets.map((b, i) => <li key={i}>{fill(b)}</li>)}</ul>}
            {s.after?.map((p, i) => <p key={`a${i}`}>{fill(p)}</p>)}
          </section>
        ))}
      </div>
    </InfoShell>
  );
}