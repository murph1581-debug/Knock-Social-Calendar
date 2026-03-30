# Knock - Social Calendar Application

## Overview

Knock is a social calendar application designed to simplify schedule coordination among friends. It allows users to create and manage calendar entries, organize friends into groups, and participate in events. Key features include a unique "Hangout Request System" for spontaneous meetups, an "RSVP System" for event management, and "Friend Recommendations" to expand social circles. The application aims to provide a seamless and interactive experience for managing social engagements, using real-time updates and intuitive UI elements like a weekly calendar grid and friend knockboards.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
The frontend is built with React 18 and TypeScript, utilizing Wouter for routing and TanStack React Query for state management. Styling is handled with Tailwind CSS and the shadcn/ui component library, while Framer Motion provides UI animations. Form handling is managed by React Hook Form with Zod validation. The application follows a component-based architecture with dedicated directories for pages, reusable components, custom hooks, and UI primitives.

### Backend Architecture
The backend is powered by Express.js with TypeScript. It uses Drizzle ORM with PostgreSQL for database interactions. Authentication is JWT-based, supporting OTP email, Google Sign-In, and Apple Sign-In. RESTful API endpoints are defined in `shared/routes.ts` with Zod schemas for validation, ensuring a type-safe contract between frontend and backend.

### Data Model
The data model, defined in `shared/schema.ts`, includes `users`, `friendships`, `friendGroups`, `calendarEntries`, `eventAttendees`, `hangoutRequests`, and `friendRecommendations` tables, among others. These tables manage user accounts, social connections, event details, and interaction statuses.

### Shared Code
The `shared/` directory centralizes common code used by both frontend and backend, including Drizzle table definitions, Zod schemas for API contracts, and authentication-related models, ensuring consistency and type safety across the full-stack.

### UI/UX Decisions
The application features a weekly calendar grid view with color-coded entries (green for available, blue for confirmed, orange for user's entries). It supports compact hours mode, multi-day event display, and proper handling of overlapping events. Mobile views are optimized with 3-day navigation and axis locking. Friend Knockboard Sheets provide a quick overview of a friend's availability and events.

### Technical Implementations
- **Hangout Request System**: Users can mark available slots, and friends can request hangouts, triggering "Knock-Knock" notifications. Acceptance includes privacy options and real-time updates.
- **RSVP System**: Events can request RSVPs, automatically inviting attendees and tracking responses.
- **Friend Recommendations**: A system to suggest friends to users based on mutual connections, with acceptance and dismissal options.
- **Friend Knockboard Sheet**: A bottom sheet displaying a friend's upcoming events and availability.
- **PWA Support**: The application is a Progressive Web App, offering installability, offline capabilities via a service worker, and push notifications.
- **Push Notifications**: Utilizes Web Push API with VAPID keys for secure notifications, including a synthesized "knock" sound and app badge updates.
- **Username System**: Users create unique usernames for identification and search, with real-time availability checks.
- **Event Messages**: Hosts can send messages to attendees with optional push notifications and track RSVP reminders.
- **Event Itinerary**: Hosts and attendees can add itinerary items with photos, integrating with object storage.

## External Dependencies

### Database
- **PostgreSQL**: Primary data store.
- **Drizzle ORM**: Used for type-safe database interactions and migrations.

### Authentication
- **JWT-based Auth**: Standard for all authentication.
- **OTP Email Auth**: Email-based one-time password login using Resend.
- **Google Sign-In**: Integration for mobile and server-side OAuth flows.
- **Apple Sign-In**: Integration for mobile authentication.

### Email
- **Resend**: Transactional email service for sending OTP codes.

### UI Component Library
- **shadcn/ui**: Pre-built, accessible components based on Radix UI.
- **Radix UI**: Headless UI primitives for accessibility.
- **Lucide React**: Icon library.

### Key NPM Packages
- `@tanstack/react-query`: For data fetching and caching.
- `date-fns`: For date manipulation.
- `framer-motion`: For UI animations.
- `react-hook-form` + `@hookform/resolvers`: For form handling and validation.
- `zod`: For runtime type validation.
- `wouter`: For lightweight routing.