# Smart Courier Box (SCB)

![CI](https://github.com/RileyBax/Smart-Courier-Box/actions/workflows/main.yaml/badge.svg)
[![Deploy web-frontend](https://img.shields.io/badge/Vercel-web--frontend-000?logo=vercel)](apps/web-frontend/)
[![Deploy web-backend](https://img.shields.io/badge/Vercel-web--backend-000?logo=vercel)](apps/web-backend/)
[![Deploy simulator](https://img.shields.io/badge/Vercel-simulator-000?logo=vercel)](apps/simulator/)

The Smart Courier Box (SCB) is a secure, semi-automated delivery system that helps prevent parcel theft and misplacement, with a modern web experience for users and couriers.

## Table of Contents

- [Features](#features)
- [Monorepo layout](#monorepo-layout)
- [How to run (monorepo helpers)](#how-to-run-monorepo-helpers)
- [Quick links](#quick-links)
- [Team](#team)

## Features

- 📦 Secure and contactless parcel delivery
- 🔒 User authentication and parcel access control
- 🌐 Real-time status updates and notifications
- 📱 Responsive and user-friendly web application

## Monorepo layout

This repo hosts multiple apps and a shared package:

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

## Quick links

- Web Frontend (Next.js): apps/web-frontend/README.md
- Web Backend (Next.js API): apps/web-backend/README.md
- Simulator (Vite): apps/simulator/README.md
- Mobile (Expo): apps/mobile/README.md

## Team

- Riley Baxter
- Xu Zhang
- Peiyuan Li
- Troy Meredith
- Marlon Gao
- Jiahe Teng
