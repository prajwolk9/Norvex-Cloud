# Norvex Cloud Talent Platform

The recruitment, training and project platform for **Norvex Cloud**, a remote workforce company focused on **AI data collection and data annotation**.

We bring motivated people from every background into the field of AI. Contributors work remotely on their own schedule, and we train them for every project before they are officially enrolled.

> Everyone has a place in AI.

## What the platform does

| For visitors (no login) | For contributors (login) | For our team (admin) |
|---|---|---|
| Home, About (with testimonials), How it works, Code of Conduct, Policies, Blog | Register, build a profile, take assessments, view open opportunities and apply, follow training materials, see results | Review profiles, manage opportunities and assessments, run trials, review quality |

## How our projects work

1. **Training:** a project-specific training session, usually on-site at our office, or online for simpler projects.
2. **Trial task:** one or more tasks that show the participant understood the instructions.
3. **Enrollment:** approved participants are enrolled. Training alone does not guarantee enrollment.
4. **Work, quality check, payment:** a three-month cycle per batch. Work in month 1, quality check in month 2, payment of approved data in month 3.

The full details are published on the site at `/how-it-works`, with the standards at `/code-of-conduct` and `/policies`.

## Tech stack

- Next.js 16, React 19, TypeScript
- SQLite for data, with private file uploads
- Built-in login, roles and email (SMTP or HTTPS mail service)
- Node.js 24+

## Running it locally

1. Install **Node.js 24 or newer**.
2. Install dependencies:
   ```sh
   npm ci
   ```
3. Create your local settings (the defaults work for local use):
   ```sh
   cp .env.example .env.local        # Windows: copy .env.example .env.local
   ```
4. Start the development server:
   ```sh
   npm run dev
   ```
5. Open <http://127.0.0.1:3002>.

Useful commands:

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run typecheck` | Check TypeScript |
| `npm test` | Run the tests |
| `npm run lint` | Run the linter |
| `npm run build` / `npm start` | Build and run for production |
| `npm run admin:create` | Create the first administrator |
| `npm run data:backup` | Back up the database and uploads |

## Editing site content (no coding needed)

Brand and public content live in `site/` and `public/site/`.

| To change | Edit |
|---|---|
| Logo and favicon | `public/site/logo.jpg`, `public/site/favicon.svg` |
| Brand name, support email, email colors | `site/brand.json` |
| Homepage text and steps (English and Chinese) | `site/home.json` |
| Brand colors | `site/theme.css` |
| Testimonials and blog posts | `site/pages.json` |
| About page text | `app/about/AboutContent.tsx` |
| How it works, Code of Conduct, Policies | `app/how-it-works/`, `app/code-of-conduct/`, `app/policies/` |
| Policy PDFs for download | `public/policies/` |

### Adding a testimonial

Add an entry to `testimonials.items` in `site/pages.json`. They appear on the About page and scroll automatically.

```json
{
  "name": "Full Name",
  "gender": "male",
  "role": { "en": "Project name" },
  "quote": { "en": "Their words." }
}
```

`gender` is `"male"` or `"female"` and sets the icon and card color. Add a `zh` line to `role` or `quote` for a Chinese version. Only publish testimonials from people who have agreed to it.

### Adding a blog post

Add an entry to `blog.posts` in `site/pages.json` with `title`, `date`, `summary` (each text in `en` and `zh`) and an optional `href`.

## Content standards

- Keep public pages consistent with our policies. Do not promise work, income or fixed hours. Contributors are independent freelancers, projects are not guaranteed, and there is no fixed salary.
- Payment timing (the three-month cycle) and the commitment-period rule must stay visible on the site.
- Review any translation with a native speaker before publishing, especially policy wording.

## Deploying to production

This app needs a **Node.js 24+ server with a persistent disk**, because it stores its SQLite database, private uploads, authentication data and email state. Static hosting (GitHub Pages, Vercel's static mode) cannot run it.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm start
```

Before going live:

- Set `NODE_ENV=production`, a safe `NC_SITE_ID`, `NC_DATA_DIR` (on the persistent disk), and `NC_APP_URL` (your HTTPS address).
- Configure email with SMTP or an HTTPS mail service (see `.env.example`).
- Remove `NC_DEV_MAIL` and `NC_SEED_SAMPLES`.
- Create the first administrator with `npm run admin:create`.
- Schedule `npm run data:backup`.
- Never commit `.env.local` or `.data` to Git. Both are already in `.gitignore`.

## Working with Git

- Work on a branch, open a pull request, and merge once the checks pass. The workflow in `.github/workflows/check.yml` runs `typecheck`, `test` and `build` on every push and pull request.
- Keep this repository **private**.
- Do not store passwords, tokens or personal data in the repository.

## Contact

Norvex Cloud, support email set in `site/brand.json`.