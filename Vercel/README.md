# Vercel workspace

This folder is the central record for Vercel-specific deployment settings, updates, and future features for the ITC Zepto project.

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

## Change log

Record future Vercel-specific changes here before pushing them. Keep deployment configuration in the app root so Vercel can discover it.

### 2026-12-01

- Added Vite build configuration and SPA routing in `ITC_Zepto_test_1/Z_Test_3/WEB/vercel.json`.
- Documented the Vercel project root and local development commands.
