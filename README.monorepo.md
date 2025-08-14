# Smart Courier Box Monorepo (Scaffold)

This repo hosts 4 apps and shared packages:

- apps/web-frontend: Next.js user-facing web app
- apps/web-backend: Next.js API routes (serverless) for SCB
- apps/simulator: Static simulator app (Vite)
- apps/mobile: Expo React Native app (placeholder)
- packages/shared-types: Shared TypeScript types across apps

Notes:
- Each app deploys separately (Vercel for web-frontend, web-backend, simulator; Expo for mobile).
- The current root server (`index.js`) is not modified; API code will be migrated into web-backend API routes.
- After migration, prefer Firebase Web SDK in clients and verify ID tokens on backend.
