# Knock Social Calendar - Design Guidelines

## Design Approach

**Reference-Based:** Drawing from modern productivity tools like Linear (clean typography, minimal UI) and Calendar.app (functional elegance), combined with social elements from Slack (presence indicators, user lists).

**Core Principle:** Calendar-first interface with seamless social integration. Prioritize glanceable information and rapid coordination.

## Typography System

**Primary Font:** Inter (Google Fonts)
- Headers: 600 weight, 24-32px
- Body: 400 weight, 14-16px  
- UI Labels: 500 weight, 12-14px
- Calendar dates: 500 weight, 14px

**Hierarchy:**
- App title/branding: 700 weight, 20px
- Friend names: 500 weight, 15px
- Calendar headers: 600 weight, 18px
- Event titles: 500 weight, 14px
- Time labels: 400 weight, 12px

## Layout System

**Spacing Units:** Tailwind 2, 4, 6, 8 units (p-2, h-8, gap-4, py-6)

**Grid Structure:**
- Sidebar: Fixed 280px width (w-70)
- Main view: flex-1
- Calendar cells: Equal distribution within grid
- Event cards: p-2 to p-3 depending on duration

## Component Library

### Sidebar (Fixed Left)
**Friends List:**
- Avatar + name + availability indicator (8px dot)
- Hover: Subtle background lift
- Active friend: Highlighted background
- Sections: "Available Now" (top), "All Friends" (scrollable)
- Add friend button: Fixed at bottom with border-top separator

**User Profile Card:**
- Avatar (48px) + name + status dropdown at top
- Quick stats: "X friends" / "Y events this week"

### Main Calendar View

**Header Bar:**
- Date navigation (prev/today/next)
- View toggles: Day/Week/Month as pill-style buttons
- "New Event" primary CTA button (top-right)

**Calendar Grid:**
- Week view as default
- Time slots: 30-minute increments
- Hour labels: Left gutter (40px width)
- All-day events: Compressed bar above grid

**Event Cards:**
- Rounded corners (rounded-lg)
- User events: Solid treatment
- Friends' events: Semi-transparent with border
- Multi-participant: Stacked avatars (max 3 + count)
- Duration indicator: Vertical height proportional to time
- Include: Title, time, location icon (if applicable), participant avatars

### Interaction Elements

**Friend Calendar Overlay:**
- Toggle friend calendars on/off from sidebar click
- Multiple friends: Layer with slight offsets
- Conflict detection: Highlight overlapping free time with subtle indicator

**Event Creation Modal:**
- Large overlay (max-w-2xl)
- Friend picker with multi-select checkboxes
- Date/time pickers
- Location field with map preview option
- Availability conflict warnings

**Availability Status:**
- Inline editor in profile
- Preset options: "Available", "Busy", "In a meeting", Custom
- Time range selector for temporary status

### Navigation & Controls

**Top Bar (Full Width):**
- Logo left, search center, notifications + profile right
- Search: Expandable, searches events and friends
- Notification bell with badge count

**Quick Actions:**
- Floating "+" button (bottom-right on mobile)
- Keyboard shortcuts overlay (? key)

## Responsive Behavior

**Desktop (Default):** Sidebar + full calendar grid
**Tablet:** Collapsible sidebar (toggle), week view
**Mobile:** Bottom nav (Calendar/Friends/Profile), day view default, slide-up friend drawer

## Images

**Hero Section:** Not applicable - this is a web app, not a marketing site. The calendar interface IS the primary view.

**Profile Avatars:**
- Circular, 32px (sidebar), 24px (events), 48px (profile header)
- Fallback: Colored circles with initials
- Use placeholder service for demo (e.g., UI Avatars)

**Empty States:**
- Illustration for "No events scheduled" (center of calendar)
- Illustration for "Add your first friend" (empty sidebar)
- Simple, 2-color line art style matching brand

## Key UI Patterns

**Cards:** All events and containers use rounded-xl with subtle shadows
**Buttons:** Solid primary actions, ghost secondary, consistent 40px height
**Inputs:** Clear borders, focused state with border highlight (no color spec)
**Badges:** Rounded-full for counts, pill-shaped for status tags
**Dividers:** 1px borders between sections, use sparingly

**Micro-interactions:** Smooth transitions (200-300ms), scale on hover for clickable items (scale-105), no complex animations