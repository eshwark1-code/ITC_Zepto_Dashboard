# Standalone ITC × Zepto login preview

This folder is an independent Vite + React + TypeScript app for a separate Vercel deployment. It does not import, replace, or change the ITC Zepto dashboard.

## Run locally

From this folder:

```powershell
npm install
npm run dev
```

Create a production build with `npm run build`, or preview it with `npm run preview`.

## Deploy this app to Vercel

Set the Vercel project's **Root Directory** to `Vercel` (the folder containing this README and `package.json`). The included `vercel.json` configures the Vite build and SPA fallback. You can also deploy from the repository root using:

```powershell
.\Vercel\scripts\deploy-vercel.ps1
.\Vercel\scripts\deploy-vercel.ps1 -Production
```

The existing dashboard remains a separate app under `ITC_Zepto_test_1/Z_Test_3/WEB` and is not modified by this login preview.

## Authentication status

This is a **frontend-only UI preview**. The form only performs browser-side required-field/email validation and displays a preview notice; it does not authenticate users, create sessions, or call a server. Do not enter real account passwords. Before production use, connect a real authentication provider and keep credential checks server-side.

The manual placeholder worksheet is `ITC_Zepto_test_1/LOGIN_ACCOUNTS_TEMPLATE.txt`. It is not read by this app. Never place real credentials in frontend source, environment variables prefixed with `VITE_`, or any file that is published with the static site: browser-delivered code is visible to visitors.

## Project structure

- `src/App.tsx` — login page and preview-only form behavior.
- `src/components/ui/` — reusable button, card, and input primitives.
- `src/index.css` — responsive visual system and Tailwind layers.
- `tailwind.config.js` — Tailwind content paths and brand colors.
- `vercel.json` — deployment build settings and SPA route fallback.
