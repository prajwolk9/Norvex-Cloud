# NC Talent Platform

Independent recruitment, learning, skills assessment, and project-trial platform.

## Customizing Your Brand & Homepage (No Code Changes Needed)

All site-owned branding and homepage content live in `site/` and `public/site/`. Platform updates never overwrite these folders:

1. **Change Logo & Favicon**:
   - Replace `public/site/logo.jpg` (or update `logo.src` / `logo.style` in `site/brand.json`).
   - Replace `public/site/favicon.svg`.
2. **Change Brand Name, Support Email & Mail Accent**:
   - Edit `site/brand.json` (`name`, `company`, `supportEmail`, `mailTheme`).
3. **Edit Homepage Copy & Steps**:
   - Edit `site/home.json` (`title`, `subtitle`, `steps`, `expectations`) in English (`en`) and Chinese (`zh`).
   - To edit full page layout, update `site/TalentLanding.tsx`.
4. **Adjust Brand Colors**:
   - Edit CSS variables in `site/theme.css`.

## Receiving Platform Updates

Platform updates arrive via Pull Request without modifying `site/` or `public/site/`.

1. Open the Pull Request and wait for automated checks (`typecheck`, `test`, `build`) to pass.
2. Merge the Pull Request on GitHub when you are ready to deploy.
3. Do not manually edit shared engine files (`app/`, `lib/`, `scripts/`) unless coordinating an upgrade.

## Production Deployment

This application runs on a **Node.js 24+** server with persistent disk (required for SQLite database, private uploads, authentication, and email). Static hosting such as GitHub Pages cannot run the backend.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm start
```

Before starting production:
- Set `NODE_ENV=production`, a safe `NC_SITE_ID`, `NC_DATA_DIR`, `NC_APP_URL` (HTTPS), and SMTP or HTTPS mail settings.
- Unset `NC_DEV_MAIL` and `NC_SEED_SAMPLES`.
- Bootstrap the first administrator with `npm run admin:create`.
