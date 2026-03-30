# Knock - Social Calendar Application

## Overview

Knock is a social calendar application that enables users to coordinate schedules with friends. Users can create calendar entries (available times, unavailable periods, or events), manage friendships, organize friends into groups, and join or invite others to events. The app uses JWT-based authentication (OTP email, Google Sign-In, Apple Sign-In) and provides a weekly calendar grid view with real-time friend status visibility.

## Key Features

### Hangout Request System
- **Available Time Slots**: Users can create "available" time slots (shown in green) to indicate when they're free to hang out
- **Requesting Hangouts**: Friends can click on available slots to request a meetup with a title and proposed time
- **Knock-Knock Notifications**: When a hangout request arrives, a knock-knock sound plays via Web Audio API
- **Accept/Decline Flow**: Users see pending requests in a bell notification popover with accept/decline buttons
- **Privacy Options**: When accepting, users can toggle "Open to other friends" to allow others to join the hangout
- **Acceptance Notifications**: When a friend accepts a hangout request, the requester receives a notification with green highlight and "Got it!" dismiss button
- **Silent Decline**: Declining a hangout request is silent - no toast shown to decliner, no notification sent to requester
- **Error Handling**: If accepting a hangout fails, an error toast is displayed with the failure reason
- **Color Scheme**: Green = available slots, Blue = confirmed events with attendees, Orange = user's calendar entries

### RSVP System
- **Request RSVP Toggle**: When creating events visible to specific friends or groups, users can enable "Request RSVP"
- **Auto-Invite**: When RSVP is enabled, all visible friends/group members are automatically added as attendees with "invited" status
- **RSVP Notifications**: Invited friends receive RSVP invitations in their Invitations tab with Yes/No/Maybe response buttons
- **Response Tracking**: Event details show RSVP responses grouped by status (Yes, Maybe, No, Awaiting Response)
- **Backend Route**: `/api/calendar/:id/rsvp` handles RSVP responses with authorization checks

### Friend Knockboard Sheet
- **Bottom Bar Behavior**: When viewing a friend's calendar, the purple "{name}'s Knockboard" bar at the bottom now opens a bottom sheet (not the friend profile — that's accessed via the avatar/name in the top bar)
- **Content**: Shows the friend's upcoming events and availability for the next 30 days, grouped by day
- **Filtering**: Only shows events that are `openToJoin: true` OR where the current user `isAttendee: true`; also shows `available` type slots (shown in green as "Free — available to hang")
- **Tappable Cards**: Each entry opens the full EventDialog (or HangoutRequest dialog for available slots)
- **Badges**: "Going" (blue), "RSVP" (outline), "Open" (purple) badges on each card
- **Auto-close**: Sheet closes automatically when the user switches to a different friend
- **Component**: `client/src/components/FriendKnockboardSheet.tsx`

### Calendar Display
- **Compact Hours Mode**: Toggle in settings to halve hour row heights (25px vs 50px), showing double the hours in the same viewport. Persisted in localStorage (`knockCondensedView`)
- Weekly grid view showing all 24 hours
- Mobile shows 3 days with smooth drag navigation (slow drag = 1 day, quick swipe = 3 days)
- Axis locking: detects horizontal vs vertical touch intent and locks to one axis
- Profile pictures and avatars with image cropping support
- Multi-day events display across all days they span (e.g., a 2-day event shows on both days with appropriate time portions)
- Overlapping events display side-by-side with proper column positioning
- Desktop scrollbar alignment compensated with padding to keep header aligned with body

### PWA (Progressive Web App)
- Installable to home screen on mobile devices
- Service worker for caching and faster loading
- Works offline for basic functionality
- Full-screen standalone mode (no browser bar)

### Push Notifications
- **Web Push API**: Uses VAPID keys for secure push notifications
- **Knock Sound**: Synthesized wooden door knock sound (two knocks) using Web Audio API
- **App Badge**: Updates app icon badge with notification count (uses Badging API on self.registration in service worker)
- **Notification Triggers**: Push notifications sent for hangout requests, acceptances, RSVP invitations, event joins, and availability knocks
- **Permission Prompt**: NotificationPermissionPrompt component asks users to enable notifications
- **Subscription Storage**: Push subscriptions stored in `pushSubscriptions` table (endpoint, p256dh, auth keys)
- **Backend Module**: `server/pushNotifications.ts` handles sending push notifications via web-push library
- **Service Worker**: `client/public/sw.js` handles push events, displays notifications, updates badges, and triggers knock sound via client message

### Username System
- **Username Creation**: New users are prompted to create a username via ProfileSetupDialog on first login (non-dismissible until username is set)
- **Username Format**: 2-20 characters, letters, numbers, and dashes only, stored in lowercase
- **Real-time Availability**: Username availability is checked in real-time with visual indicators (green checkmark = available, red X = taken)
- **Username Display**: Usernames are displayed as the primary identifier throughout the app (friend lists, search results, calendar headers)
- **Username Editing**: Users can edit their username via the profile dialog (accessed by clicking their avatar)
- **Search by Username**: Users can search for friends by username in addition to email

### Event Messages (Host-to-Attendee)
- **Messages Section**: Displayed inside EventDialog below description for existing "event" type entries
- **Host Actions**: "Message Attendees" button opens a textarea; on send, optional push notification goes to all attendees
- **Remind RSVP Button**: Visible to host only when event has `requiresRsvp=true` and at least one attendee still in `invited` status; triggers push notification reminders
- **Edit Flow**: Host can edit messages; Save shows a confirmation dialog asking whether to re-notify guests ("Just Save" vs "Yes, Notify Guests")
- **Delete**: Host can delete any message instantly
- **Guest View**: Attendees/guests see the messages list (read-only); no host action buttons shown
- **Backend Routes**: `/api/calendar/:entryId/messages` (GET/POST), `/api/calendar/:entryId/messages/:id` (PUT/DELETE), `/api/calendar/:entryId/remind-rsvp` (POST)
- **DB Table**: `event_messages` (id, entry_id, host_id, content, created_at, updated_at)
- **Hook**: `client/src/hooks/use-event-messages.ts`

### Event Itinerary
- **Add Itinerary**: Event hosts and attendees with going/maybe status can add itinerary items (photo + description)
- **Photo Upload**: Uses object storage integration for uploading itinerary photos
- **Multiple Items**: Events can have multiple itinerary items, ordered by sortOrder
- **Authorization**: Only event host OR attendees with 'going' or 'maybe' status can view/edit itinerary
- **Security**: Update/delete operations enforce entryId validation to prevent cross-event modification
- **Backend Routes**: 
  - GET /api/calendar/:entryId/itinerary - list items
  - POST /api/calendar/:entryId/itinerary - create item  
  - PUT /api/calendar/:entryId/itinerary/:id - update item
  - DELETE /api/calendar/:entryId/itinerary/:id - delete item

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
- **Authentication**: JWT-based auth (OTP email, Google Sign-In, Apple Sign-In)
- **Auth Middleware**: `server/authMiddleware.ts` - Bearer token validation, user lookup by email
- **Auth Routes**: `server/otpAuth.ts` - OTP send/verify, Google/Apple mobile auth, Google OAuth server-side flow, `/api/auth/user`
- **API Design**: RESTful endpoints defined in `shared/routes.ts` with Zod schemas

Key server files:
- `server/index.ts` - Express app setup and middleware
- `server/routes.ts` - API route definitions
- `server/authMiddleware.ts` - JWT auth middleware (isAuthenticated)
- `server/otpAuth.ts` - Authentication routes (OTP, Google, Apple, user lookup)
- `server/storage.ts` - Database operations (IStorage interface)
- `server/db.ts` - Drizzle database connection

### Data Model
Defined in `shared/schema.ts`:
- **users** - User accounts (created via OTP/Google/Apple auth)
- **friendships** - Friend connections with status (pending/accepted)
- **friendGroups** - Named groups of friends per user
- **friendGroupMembers** - Group membership assignments
- **calendarEntries** - Calendar events with type (available/unavailable/event), visibility settings
- **eventAttendees** - Track who's attending events (going/maybe/invited/requested status)
- **hangoutRequests** - Track hangout requests for available time slots with status (pending/accepted/declined) and requesterNotified flag for acceptance notifications

### Shared Code
The `shared/` directory contains code used by both frontend and backend:
- `shared/schema.ts` - Drizzle table definitions and Zod schemas
- `shared/routes.ts` - API contract with paths, methods, and input/output schemas
- `shared/models/auth.ts` - User table definitions

## External Dependencies

### Database
- **PostgreSQL** - Primary data store, connected via `DATABASE_URL` environment variable
- **Drizzle ORM** - Type-safe database queries with schema in `shared/schema.ts`
- **drizzle-kit** - Database migrations via `npm run db:push`

### Authentication
- **JWT-based Auth** - All authentication uses JWT tokens (Bearer tokens in Authorization header)
- **OTP Email Auth** - Email-based one-time password login
  - `POST /auth/send-otp` - Sends 6-digit code via Resend email (5-min expiry)
  - `POST /auth/verify-otp` - Verifies code, creates user if needed, returns JWT token (7-day expiry)
  - `GET /mobile?token=XYZ` - Verifies JWT and redirects to app (for WebView entry)
  - OTP codes stored in-memory (Map), not persisted to database
  - Uses Resend integration for email delivery
- **Google Sign-In**: `POST /auth/google-mobile` - Verifies Google ID token, upserts user
- **Google OAuth Server-Side Flow** (for iOS Safari):
  - `GET /auth/google-mobile-init` - Initiates Google OAuth, redirects to Google consent screen
  - `GET /auth/google-mobile-callback` - Handles OAuth callback, exchanges code for tokens, upserts user, redirects to `knock://auth?token=JWT`
  - Requires `GOOGLE_CLIENT_SECRET` environment variable
- **Apple Sign-In**: `POST /auth/apple-mobile` - Verifies Apple identity token, upserts user
- **User Endpoint**: `GET /api/auth/user` - Returns authenticated user from Bearer token
- **Auth Middleware**: `server/authMiddleware.ts` - Validates Bearer JWT, looks up user by email, sets `req.user`
- **Frontend Auth**: JWT stored in `localStorage.mobile_jwt`, sent via `authFetch()` helper and `getAuthHeaders()`
- **Required Environment Variables**:
  - `DATABASE_URL` - PostgreSQL connection string
  - `JWT_SECRET` - Secret for signing JWT tokens

### Email
- **Resend** - Transactional email service (via Replit integration)
- Used for sending OTP login codes
- Client module: `server/resendClient.ts` (uses Replit connector for API key)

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