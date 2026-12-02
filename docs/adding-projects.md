# Adding and managing projects

Projects appear on the public **Opportunities** page (`/opportunities`). Anyone can read open projects without logging in. Applying needs an account.

A project has three possible statuses (separate from the stage label described below):

| Status | Who can see it |
|---|---|
| **Draft** | Only your team, in the admin area |
| **Open** | Everyone, and candidates can apply |
| **Closed** | Everyone can see it with its stage label, but nobody can apply; existing applications are kept |

## Option A: add a project in the admin screen (best for one project)

1. Sign in with an **admin or manager** account and open the admin area (`/admin`).
2. Go to **Projects**, then **Positions & project interest**.
3. Click **New position** and fill in every field:

   | Field | What to write | Limit |
   |---|---|---|
   | Title | Project code and name, for example `M045 – Image Captioning` | 180 characters |
   | Summary | One or two sentences shown on the card | 500 |
   | Description | What the work is. You can use line breaks | 6000 |
   | Requirements | What contributors need, and the training or trial task | 6000 |
   | Skill | A short category, for example `Annotation` | 100 |
   | Location | For example `Remote` | 200 |
   | Languages | Languages needed | 200 |
   | Commitment | Expected hours and duration | 500 |
   | Compensation | How the rate and payment work. Do not promise earnings | 1000 |
   | Stage | Upcoming, Ongoing, On hold or Completed (the label visitors see) | |
   | Status | Leave as **Draft** until you have checked it | |

4. Click **Create**.
5. Read the project once more. When it is ready, open it, set the status to **Open**, and save. It is now public.

To edit later, open the project in the same list, change the text and save. To stop taking applications, set the status to **Closed**.

## Option B: add or update several projects from a file (best for batches)

`site/projects.json` is the list of projects. Each project has the same fields as the table above, plus a `status` (`"open"`, `"draft"` or `"closed"`) and a `phase` (the stage).

1. Open `site/projects.json`. Copy an existing entry, paste it at the end (after a comma), and change the text. Keep the double quotes.
2. In the terminal, in the project folder, run one of these:

   | Command | What it does |
   |---|---|
   | `npm run projects:sync` | Adds projects that are not in the database yet, always as **Draft**. Nothing existing changes |
   | `npm run projects:sync -- --publish` | Adds new projects with the `status` written in the file (so `open` ones go public) |
   | `npm run projects:sync -- --update` | Also rewrites the text of projects that already exist (matched by exact title) |
   | `npm run projects:sync -- --update --publish` | Rewrites text **and** applies the `status` from the file to existing projects |

3. Check the projects in the admin screen.

Notes:
- A project is matched by its **title**. If you change a title in the file, it counts as a new project.
- `--update` overwrites any edits you made to those projects in the admin screen. Choose one place to edit: the file or the admin screen.
- The sync never deletes a project. To remove one from the public page, set it to **Closed** or **Draft**.
- It writes to the database in `NC_DATA_DIR` (default `.data`). On a live server, run it on the server, in the app folder, with the same environment settings as the app.
- Back up before bulk changes: `npm run data:backup`.

## Stage labels and what visitors see

Every project card on the public page shows a **stage** label: **Ongoing**, **Upcoming**, **On hold** or **Completed**. The stage is only a label. Whether people can apply depends on the **status**:

| Stage (label) | Status to use | What visitors see |
|---|---|---|
| Ongoing | **Open** | Listed, and candidates can submit interest |
| Upcoming | **Open** | Listed, and candidates can submit interest |
| On hold | **Closed** | Listed with the label, no apply button |
| Completed | **Closed** | Listed with the label, no apply button |
| (any) | **Draft** | Hidden from visitors |

Projects are shown with ongoing ones first, then upcoming, on hold and completed. Visitors can filter by stage.

Set the stage in the admin screen with the **Stage** drop-down in the project form, or in `site/projects.json` with `"phase"` (`"ongoing"`, `"upcoming"`, `"on_hold"` or `"completed"`). When a project's stage changes, update **both** the stage and the status, for example Ongoing to Completed means Open to Closed.

## Writing good project text

- Keep claims honest. Contributors are independent freelancers, projects are not guaranteed, and there is no fixed salary.
- Say that training and a trial task come first.
- State the payment cycle in plain words, or point to the project briefing. The general rules are on `/how-it-works`.
- Don't put client names, volumes, rates, detailed rules or personal data in public project text. The internal instruction documents are for enrolled contributors, not the public page.