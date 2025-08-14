# Smart Courier Box Monorepo (Scaffold)

This repo hosts 4 apps and shared packages:

- apps/web-frontend: Next.js user-facing web app
- apps/web-backend: Next.js API routes (serverless) for SCB
- apps/simulator: Static simulator app (Vite)
- apps/mobile: Expo React Native app (placeholder)
- packages/shared-types: Shared TypeScript types across apps

Notes:
- Each app deploys separately (Vercel for web-frontend, web-backend, simulator; Expo for mobile).
- The legacy root server has been removed; use Next.js API routes in `apps/web-backend`.
- Prefer Firebase Web SDK in clients and verify ID tokens on backend.

## How to run (monorepo helpers)

Dev
web-frontend: npm run web-frontend:dev
web-backend: npm run web-backend:dev
simulator: npm run simulator:dev

Build
web-frontend: npm run web-frontend:build
web-backend: npm run web-backend:build
simulator: npm run simulator:build

Start/Preview
web-frontend: npm run web-frontend:start
web-backend: npm run web-backend:start
simulator preview: npm run simulator:preview
