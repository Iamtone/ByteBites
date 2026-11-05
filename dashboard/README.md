# ByteBites INK Dashboard (add-on app)

This folder is designed to be **added alongside** the team's existing static frontend. It does not replace or edit the team's current `frontend/index.html`, `frontend/style.css`, or `frontend/script.js`.

The dashboard is a separate React + TypeScript + Vite app with the supplied Three.js mannequin integrated. Keeping it in its own folder gives it its own `package.json`, dependencies, TypeScript configuration, and build output. It can be developed without changing the existing website files.

## Where this folder belongs

Copy the entire `dashboard` folder into the existing `frontend` folder:

```text
repository-root/
└── frontend/
    ├── index.html             # existing team file: KEEP
    ├── style.css              # existing team file: KEEP
    ├── script.js              # existing team file: KEEP
    └── dashboard/             # NEW folder from this add-on
        ├── index.html
        ├── package.json
        ├── vite.config.ts
        ├── tsconfig.json
        ├── tsconfig.app.json
        ├── tsconfig.node.json
        ├── .gitignore
        ├── README.md
        └── src/
            ├── App.tsx
            ├── main.tsx
            ├── styles.css
            └── components/
                └── BodyCanvas3D.tsx
```

**Do not copy these files over the existing `frontend/index.html`, `frontend/style.css`, or `frontend/script.js`.** This add-on intentionally has a second `index.html`, but it is located at `frontend/dashboard/index.html` and is the entry point for the separate dashboard app.

## Requirements

- Node.js 20 or newer (LTS recommended)
- npm
- Git

## Run the dashboard locally

From the repository root:

```bash
cd frontend/dashboard
npm install
npm run dev
```

Open the local URL printed by Vite. This configuration uses `http://localhost:5174`.

To verify TypeScript and create a production build:

```bash
npm run typecheck
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

The production output is written to `frontend/dashboard/dist/`. `node_modules/` and `dist/` are ignored by the `.gitignore` in this folder. Commit the generated `package-lock.json` after `npm install` so the team can install reproducibly. Do not commit `node_modules/` or `dist/` unless the team's deployment process specifically requires built output in the repository.

## How it relates to the existing website

The existing plain HTML/CSS/JavaScript site continues to run as it does today. The dashboard is started separately during development with its own Vite server. This is intentional: directly loading the React/TypeScript files from the existing static `index.html` would not work without a build tool.

This add-on does **not** edit the existing website navigation. Once the team approves how the dashboard should be exposed, a developer can add a link to the existing site and configure deployment so the contents of `frontend/dashboard/dist/` are served under the site's `/dashboard/` path. The exact deployment change depends on the team's hosting setup (GitHub Pages, Netlify, Vercel, or another host).

For a local demo, keep the original website running using the team's current method and run the dashboard separately at `http://localhost:5174`.

## Git workflow for an existing dashboard branch

Because the branch has already been created, do not create another branch unless the team asks you to. First confirm the current branch and check for existing changes:

```bash
git status --short
git branch --show-current
```

Copy only the new `dashboard` folder into `frontend/`. Then stage only this add-on, not every file in the repository:

```bash
git add frontend/dashboard
git status --short
git commit -m "Add isolated ByteBites studio dashboard"
git push -u origin YOUR_DASHBOARD_BRANCH
```

Replace `YOUR_DASHBOARD_BRANCH` with the exact name shown by `git branch --show-current`. Review the staged changes before committing. Do not use `git add .` for this contribution if other developers have unrelated or uncommitted work in the shared working tree.

If this branch was created from another frontend developer's branch, open the pull request against that same frontend branch unless your team has agreed on a different target. A branch does not automatically receive future commits from its parent branch; fetch and merge/rebase the latest parent branch when the team is ready, following the team's normal workflow.

## Included dashboard behavior

- Studio overview with demo appointment counts and upcoming bookings.
- Appointment add/edit/search/status update/delete interactions.
- Browser-local appointment persistence using `localStorage`.
- Sample artist profiles based on the supplied website content.
- 3D mannequin with front/back/left/right views, drag rotation, zoom, and body-surface selection.
- Tattoo placement planning controls and a website-content preview.

## Important prototype limitations

This is a front-end student-project prototype, not a production booking system. Appointment records are stored only in the current browser's `localStorage`; they do not sync to teammates or other devices. There is no authentication, shared database, server-side validation, email/SMS notification, payment processing, or client file upload. Use sample data only and do not enter real client personal information.

Artist names, appointment examples, availability labels, and studio information are sample data and must be confirmed by the team before public use. The mannequin is generic and intended for planning discussion, not final medical or tattooing decisions.

## Troubleshooting

- If `npm` is not recognized, install Node.js LTS and reopen the terminal.
- If port 5174 is already in use, stop the other process or change `server.port` in `vite.config.ts` and use the new URL Vite prints.
- If the mannequin does not render, use a current browser with WebGL enabled. Other dashboard controls remain available if WebGL is unsupported.
