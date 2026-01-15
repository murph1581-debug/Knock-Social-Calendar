# Knock - Social Calendar Application

## Overview

Knock is a social calendar application that enables users to coordinate schedules with friends. Users can create calendar entries (available times, unavailable periods, or events), manage friendships, organize friends into groups, and join or invite others to events. The app uses Replit Auth for authentication and provides a weekly calendar grid view with real-time friend status visibility. A knock-knock notification sound plays when new friend requests arrive.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state
- **Styling**: Tailwind CSS with shadcn/ui component library (New York style)
- **Animations**: Framer Motion for UI transitions
- **Form Handling**: React Hook Form with Zod validation
- **Build Tool**: Vite with hot module replacement

The frontend follows a component-based architecture with:
- Pages in `client/src/pages/` (Landing, Dashboard, NotFound)
- Reusable components in `client/src/components/`
- Custom hooks in `client/src/hooks/` for data fetching (use-auth, use-calendar, use-friends, use-groups)
- UI primitives in `client/src/components/ui/` (shadcn/ui components)

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **Database ORM**: Drizzle ORM with PostgreSQL
- **Authentication**: Replit Auth via OpenID Connect (passport.js strategy)
- **Session Storage**: PostgreSQL-backed sessions via connect-pg-simple
- **API Design**: RESTful endpoints defined in `shared/routes.ts` with Zod schemas

Key server files:
- `server/index.ts` - Express app setup and middleware
- `server/routes.ts` - API route definitions
- `server/storage.ts` - Database operations (IStorage interface)
- `server/db.ts` - Drizzle database connection
- `server/replit_integrations/auth/` - Replit Auth integration

### Data Model
Defined in `shared/schema.ts`:
- **users** - User accounts (managed by Replit Auth)
- **sessions** - Session storage for authentication
- **friendships** - Friend connections with status (pending/accepted)
- **friendGroups** - Named groups of friends per user
- **friendGroupMembers** - Group membership assignments
- **calendarEntries** - Calendar events with type (available/unavailable/event), visibility settings
- **eventAttendees** - Track who's attending events (going/maybe/invited status)

### Shared Code
The `shared/` directory contains code used by both frontend and backend:
- `shared/schema.ts` - Drizzle table definitions and Zod schemas
- `shared/routes.ts` - API contract with paths, methods, and input/output schemas
- `shared/models/auth.ts` - User and session table definitions for Replit Auth

## External Dependencies

### Database
- **PostgreSQL** - Primary data store, connected via `DATABASE_URL` environment variable
- **Drizzle ORM** - Type-safe database queries with schema in `shared/schema.ts`
- **drizzle-kit** - Database migrations via `npm run db:push`

### Authentication
- **Replit Auth** - OpenID Connect authentication
- **Required Environment Variables**:
  - `DATABASE_URL` - PostgreSQL connection string
  - `SESSION_SECRET` - Secret for session signing
  - `ISSUER_URL` - Replit OIDC issuer (defaults to https://replit.com/oidc)
  - `REPL_ID` - Automatically set by Replit

### UI Component Library
- **shadcn/ui** - Pre-built accessible components using Radix UI primitives
- **Radix UI** - Headless UI primitives for accessibility
- **Lucide React** - Icon library

### Key NPM Packages
- `@tanstack/react-query` - Data fetching and caching
- `date-fns` - Date manipulation for calendar functionality
- `framer-motion` - Animation library
- `react-hook-form` + `@hookform/resolvers` - Form handling with Zod validation
- `zod` - Runtime type validation
- `wouter` - Lightweight routing