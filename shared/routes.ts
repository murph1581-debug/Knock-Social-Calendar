import { z } from 'zod';
import { insertCalendarEntrySchema } from './schema';

// ============================================
// SHARED ERROR SCHEMAS
// ============================================
export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
  unauthorized: z.object({
    message: z.string(),
  }),
};

// ============================================
// API CONTRACT
// ============================================
export const api = {
  // Friends
  friends: {
    list: {
      method: 'GET' as const,
      path: '/api/friends',
      responses: {
        200: z.array(z.any()), // Typed properly in schema.ts (FriendshipResponse) but keeping simple here to avoid circular deps if needed
      },
    },
    search: {
      method: 'GET' as const,
      path: '/api/users/search',
      input: z.object({
        query: z.string(),
      }),
      responses: {
        200: z.array(z.any()), // Returns User[]
      },
    },
    request: {
      method: 'POST' as const,
      path: '/api/friends/request',
      input: z.object({
        receiverId: z.string(),
      }),
      responses: {
        201: z.any(), // Friendship
        400: errorSchemas.validation,
      },
    },
    respond: {
      method: 'PATCH' as const,
      path: '/api/friends/:id/respond',
      input: z.object({
        status: z.enum(['accepted', 'rejected']),
      }),
      responses: {
        200: z.any(), // Friendship
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/friends/:id',
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },

  // Calendar
  calendar: {
    list: {
      method: 'GET' as const,
      path: '/api/calendar',
      input: z.object({
        userId: z.string().optional(), // If provided, get that user's calendar. Else own.
        start: z.string().optional(), // ISO date
        end: z.string().optional(),   // ISO date
      }).optional(),
      responses: {
        200: z.array(z.any()), // CalendarEntryResponse[]
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/calendar',
      input: insertCalendarEntrySchema.extend({
        startTime: z.string(), // ISO strings for transport
        endTime: z.string(),
      }),
      responses: {
        201: z.any(), // CalendarEntryResponse
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/calendar/:id',
      input: insertCalendarEntrySchema.partial().extend({
        startTime: z.string().optional(),
        endTime: z.string().optional(),
      }),
      responses: {
        200: z.any(), // CalendarEntryResponse
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/calendar/:id',
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
    join: {
      method: 'POST' as const,
      path: '/api/calendar/:id/join',
      input: z.object({
        status: z.enum(['going', 'maybe']).default('going'),
      }),
      responses: {
        200: z.any(), // EventAttendee
        404: errorSchemas.notFound,
      },
    },
    leave: {
      method: 'POST' as const,
      path: '/api/calendar/:id/leave',
      responses: {
        200: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
};

// ============================================
// HELPER
// ============================================
export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
