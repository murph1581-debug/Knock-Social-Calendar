import { z } from 'zod';
import { insertCalendarEntrySchema, insertFriendGroupSchema, insertHangoutRequestSchema } from './schema';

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
        200: z.array(z.any()),
      },
    },
    search: {
      method: 'GET' as const,
      path: '/api/users/search',
      input: z.object({
        query: z.string(),
      }),
      responses: {
        200: z.array(z.any()),
      },
    },
    request: {
      method: 'POST' as const,
      path: '/api/friends/request',
      input: z.object({
        receiverId: z.string(),
      }),
      responses: {
        201: z.any(),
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
        200: z.any(),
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
    mute: {
      method: 'POST' as const,
      path: '/api/friends/:id/mute',
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    unmute: {
      method: 'POST' as const,
      path: '/api/friends/:id/unmute',
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
  },

  // Groups
  groups: {
    list: {
      method: 'GET' as const,
      path: '/api/groups',
      responses: {
        200: z.array(z.any()),
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/groups',
      input: insertFriendGroupSchema,
      responses: {
        201: z.any(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/groups/:id',
      input: insertFriendGroupSchema,
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/groups/:id',
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
    addMember: {
      method: 'POST' as const,
      path: '/api/groups/:id/members',
      input: z.object({ friendId: z.string() }),
      responses: {
        201: z.any(),
        404: errorSchemas.notFound,
      },
    },
    removeMember: {
      method: 'DELETE' as const,
      path: '/api/groups/:id/members/:friendId',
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
        userId: z.string().optional(),
        start: z.string().optional(),
        end: z.string().optional(),
      }).optional(),
      responses: {
        200: z.array(z.any()),
      },
    },
    mutualAudience: {
      method: 'GET' as const,
      path: '/api/calendar/:id/mutual-audience',
      responses: {
        200: z.object({
          users: z.array(z.object({
            id: z.string(),
            username: z.string().nullable(),
            firstName: z.string().nullable(),
            lastName: z.string().nullable(),
            profileImageUrl: z.string().nullable(),
          })),
        }),
        400: errorSchemas.validation,
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/calendar',
      input: insertCalendarEntrySchema.extend({
        startTime: z.string(),
        endTime: z.string(),
        recurrenceEndDate: z.string().nullable().optional(),
        inviteFriendIds: z.array(z.string()).optional(),
      }),
      responses: {
        201: z.any(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/calendar/:id',
      input: insertCalendarEntrySchema.partial().extend({
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        recurrenceEndDate: z.string().nullable().optional(),
        inviteFriendIds: z.array(z.string()).optional(),
      }),
      responses: {
        200: z.any(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/calendar/:id',
      input: z.object({
        deleteFutureRecurrences: z.boolean().optional(),
      }).optional(),
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
    join: {
      method: 'POST' as const,
      path: '/api/calendar/:id/join',
      input: z.object({
        status: z.enum(['going', 'maybe', 'invited']).default('going'),
      }),
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    share: {
      method: 'POST' as const,
      path: '/api/calendar/:id/share',
      input: z.object({
        allFriends: z.boolean().optional(),
        friendIds: z.array(z.string()).optional(),
        // When true, friendIds is the complete new list (removals allowed;
        // empty list revokes the share entirely)
        replace: z.boolean().optional(),
      }),
      responses: {
        200: z.any(),
        400: errorSchemas.validation,
        403: z.object({ message: z.string() }),
        404: errorSchemas.notFound,
      },
    },
    leave: {
      method: 'POST' as const,
      path: '/api/calendar/:id/leave',
      input: z.object({
        // When true, also revoke the leaver's share so their friends lose visibility
        unshare: z.boolean().optional(),
      }).optional(),
      responses: {
        200: z.void(),
        404: errorSchemas.notFound,
      },
    },
    shareMine: {
      method: 'GET' as const,
      path: '/api/calendar/:id/share/mine',
      responses: {
        200: z.object({ shared: z.boolean(), friendIds: z.array(z.string()) }),
        404: errorSchemas.notFound,
      },
    },
    invite: {
      method: 'POST' as const,
      path: '/api/calendar/:id/invite',
      input: z.object({
        friendId: z.string(),
      }),
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    respondRsvp: {
      method: 'POST' as const,
      path: '/api/calendar/:id/rsvp',
      input: z.object({
        status: z.enum(['going', 'maybe', 'declined']),
      }),
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
  },

  // Profile
  profile: {
    update: {
      method: 'PATCH' as const,
      path: '/api/profile',
      input: z.object({
        firstName: z.string().optional(),
        lastName: z.string().optional(),
        profileImageUrl: z.string().optional(),
        username: z.string().min(2).max(20).regex(/^[a-zA-Z0-9-]+$/).optional(),
        remindersEnabled: z.boolean().optional(),
        reminderMinutesOfDay: z.number().int().min(0).max(1439).optional(),
      }),
      responses: {
        200: z.any(),
        400: errorSchemas.validation,
      },
    },
    checkUsername: {
      method: 'GET' as const,
      path: '/api/profile/check-username',
      input: z.object({
        username: z.string(),
      }),
      responses: {
        200: z.object({
          available: z.boolean(),
          username: z.string(),
        }),
      },
    },
  },

  // Hangout Requests
  hangouts: {
    list: {
      method: 'GET' as const,
      path: '/api/hangouts',
      responses: {
        200: z.array(z.any()),
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/hangouts',
      input: insertHangoutRequestSchema.omit({ requesterId: true }).extend({
        proposedStartTime: z.string(),
        proposedEndTime: z.string(),
      }),
      responses: {
        201: z.any(),
        400: errorSchemas.validation,
      },
    },
    respond: {
      method: 'PATCH' as const,
      path: '/api/hangouts/:id/respond',
      input: z.object({
        status: z.enum(['accepted', 'declined']),
        openToOthers: z.boolean().optional(),
      }),
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/hangouts/:id',
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
  },

  // Notifications
  notifications: {
    list: {
      method: 'GET' as const,
      path: '/api/notifications',
      responses: {
        200: z.object({
          hangoutRequests: z.array(z.any()),
          acceptedHangouts: z.array(z.any()),
          specificEvents: z.array(z.any()),
          eventChanges: z.array(z.any()),
          availabilityKnocks: z.array(z.any()),
          eventJoins: z.array(z.any()),
          eventSharesReceived: z.array(z.any()),
          eventComments: z.array(z.any()),
          pendingRecommendations: z.array(z.any()),
          friendRequests: z.array(z.any()),
          acceptedFriends: z.array(z.any()),
        }),
      },
    },
    today: {
      method: 'GET' as const,
      path: '/api/notifications/today',
      input: z.object({
        tzOffset: z.coerce.number().optional(),
      }),
      responses: {
        200: z.array(z.any()),
      },
    },
    markEventChangeRead: {
      method: 'POST' as const,
      path: '/api/notifications/event-change/:id/read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    markFriendAcceptedRead: {
      method: 'POST' as const,
      path: '/api/notifications/friend-accepted/:id/read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    markAvailabilityKnockRead: {
      method: 'POST' as const,
      path: '/api/notifications/availability-knock/:id/read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    markHangoutNotified: {
      method: 'POST' as const,
      path: '/api/notifications/hangout/:id/notified',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    markEventJoinRead: {
      method: 'POST' as const,
      path: '/api/notifications/event-join/:id/read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    markEventShareRead: {
      method: 'POST' as const,
      path: '/api/notifications/event-share/:id/read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    deleteEventShare: {
      method: 'DELETE' as const,
      path: '/api/notifications/event-share/:id',
      responses: {
        200: z.object({ success: z.boolean() }),
        404: errorSchemas.notFound,
      },
    },
    markEventCommentRead: {
      method: 'POST' as const,
      path: '/api/notifications/event-comment/:id/read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    deleteEventComment: {
      method: 'DELETE' as const,
      path: '/api/notifications/event-comment/:id',
      responses: {
        200: z.object({ success: z.boolean() }),
        404: errorSchemas.notFound,
      },
    },
    markAllRead: {
      method: 'POST' as const,
      path: '/api/notifications/mark-all-read',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    deleteEventJoin: {
      method: 'DELETE' as const,
      path: '/api/notifications/event-join/:id',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    deleteEventChange: {
      method: 'DELETE' as const,
      path: '/api/notifications/event-change/:id',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
    deleteAvailabilityKnock: {
      method: 'DELETE' as const,
      path: '/api/notifications/availability-knock/:id',
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
  },

  // Availability Knocks
  availabilityKnocks: {
    create: {
      method: 'POST' as const,
      path: '/api/availability-knock',
      input: z.object({
        receiverId: z.string(),
      }),
      responses: {
        201: z.any(),
        400: errorSchemas.validation,
      },
    },
  },

  // Local Events (Ticketmaster)
  localEvents: {
    search: {
      method: 'GET' as const,
      path: '/api/local-events',
      input: z.object({
        lat: z.string().optional(),
        lng: z.string().optional(),
        city: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }),
      responses: {
        200: z.any(),
        500: errorSchemas.internal,
      },
    },
  },

  // Event Itinerary
  itinerary: {
    list: {
      method: 'GET' as const,
      path: '/api/calendar/:entryId/itinerary',
      responses: {
        200: z.array(z.any()),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/calendar/:entryId/itinerary',
      input: z.object({
        photoUrl: z.string().optional(),
        description: z.string().optional(),
      }),
      responses: {
        201: z.any(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/calendar/:entryId/itinerary/:id',
      input: z.object({
        photoUrl: z.string().optional().nullable(),
        description: z.string().optional().nullable(),
        sortOrder: z.number().optional(),
      }),
      responses: {
        200: z.any(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/calendar/:entryId/itinerary/:id',
      responses: {
        204: z.void(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    uploadPhoto: {
      method: 'POST' as const,
      path: '/api/calendar/:entryId/itinerary/upload',
      responses: {
        200: z.object({
          url: z.string(),
        }),
        403: errorSchemas.unauthorized,
        500: errorSchemas.internal,
      },
    },
  },

  // Event Messages
  eventMessages: {
    list: {
      method: 'GET' as const,
      path: '/api/calendar/:entryId/messages',
      responses: {
        200: z.array(z.any()),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/calendar/:entryId/messages',
      input: z.object({
        content: z.string().min(1),
        notifyAttendees: z.boolean().optional().default(true),
      }),
      responses: {
        201: z.any(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/calendar/:entryId/messages/:id',
      input: z.object({
        content: z.string().min(1),
        notifyAttendees: z.boolean().optional().default(false),
      }),
      responses: {
        200: z.any(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/calendar/:entryId/messages/:id',
      responses: {
        204: z.void(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
    remindRsvp: {
      method: 'POST' as const,
      path: '/api/calendar/:entryId/remind-rsvp',
      responses: {
        200: z.object({ sent: z.number() }),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
  },

  // Push Notifications
  push: {
    vapidKey: {
      method: 'GET' as const,
      path: '/api/push/vapid-key',
      responses: {
        200: z.object({
          publicKey: z.string().nullable(),
        }),
      },
    },
    subscribe: {
      method: 'POST' as const,
      path: '/api/push/subscribe',
      input: z.object({
        endpoint: z.string(),
        keys: z.object({
          p256dh: z.string(),
          auth: z.string(),
        }),
        tzOffset: z.number().int().optional(),
      }),
      responses: {
        201: z.object({ message: z.string() }),
        400: errorSchemas.validation,
      },
    },
    unsubscribe: {
      method: 'POST' as const,
      path: '/api/push/unsubscribe',
      input: z.object({
        endpoint: z.string(),
      }),
      responses: {
        200: z.object({ message: z.string() }),
      },
    },
  },

  // Safety reports (including child safety concerns)
  safety: {
    createReport: {
      method: 'POST' as const,
      path: '/api/safety-reports',
      responses: {
        201: z.object({ success: z.boolean() }),
        400: errorSchemas.validation,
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
