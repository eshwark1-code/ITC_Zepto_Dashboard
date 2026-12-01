# Vercel workspace

This folder is the central record for Vercel-specific deployment settings, workflows, updates, and future features for the ITC Zepto project.

Keep new Vercel-related documentation, deployment helpers, and configuration snapshots here. The live app configuration files remain in the app roots because Vercel must discover them there.

## Included features

- Vite production build configuration.
- Single-page-app browser-refresh routing.
- Local Vercel development with `vercel dev`.
- Preview deployments with `vercel`.
- Production deployments with `vercel --prod`.
- GitHub-to-Vercel automatic deployment support.
- GitHub-linked commit identity so Vercel can associate automatic deployments with the project owner.
- Central deployment configuration snapshot in [`config/vercel.json`](./config/vercel.json).
- Reusable deployment command in [`scripts/deploy-vercel.ps1`](./scripts/deploy-vercel.ps1).

## Current deployment app

The Vercel project should use this folder as its **Root Directory**:

```text
ITC_Zepto_test_1/Z_Test_3/WEB
```

That folder contains the live Vite dashboard and its deployment configuration:

- `ITC_Zepto_test_1/Z_Test_3/WEB/vercel.json`
- `ITC_Zepto_test_1/Z_Test_3/WEB/package.json`
- `ITC_Zepto_test_1/Z_Test_3/WEB/src/`
- `ITC_Zepto_test_1/Z_Test_3/WEB/public/`

## Local Vercel development

From the configured app root:

```powershell
Set-Location .\ITC_Zepto_test_1\Z_Test_3\WEB
npm install
npm install --global vercel
vercel login
vercel link
vercel dev
```

Deploy manually to production with:

```powershell
vercel --prod
```

Or run the shared deployment helper from the repository root:

```powershell
.\Vercel\scripts\deploy-vercel.ps1
.\Vercel\scripts\deploy-vercel.ps1 -Production
```

## Change log

Record future Vercel-specific changes here before pushing them. Keep deployment configuration in the app root so Vercel can discover it. When changing the configuration, update [`config/vercel.json`](./config/vercel.json) and both app-root `vercel.json` files together.

Automatic Git commits use the GitHub-linked identity `eshwark1-code <eshwark1-code@users.noreply.github.com>`. This is important for Vercel projects that block deployments from commit authors who are not recognized as project or team members.

### 2026-12-01

- Added Vite build configuration and SPA routing in `ITC_Zepto_test_1/Z_Test_3/WEB/vercel.json`.
- Documented the Vercel project root and local development commands.
