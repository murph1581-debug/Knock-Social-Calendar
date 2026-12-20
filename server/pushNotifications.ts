import webpush from 'web-push';
import { storage } from './storage';

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@knock.app';

// Kill switch for outbound push (and the reminder scheduler). Off this server's copy of
// real user data until cutover so we never double-notify people while Replit is live.
// On Replit (REPL_ID set) it stays on; elsewhere set PUSH_NOTIFICATIONS_ENABLED=true.
export const PUSH_ENABLED =
  !!process.env.REPL_ID || process.env.PUSH_NOTIFICATIONS_ENABLED === 'true';
if (!PUSH_ENABLED) {
  console.warn('[push] outbound push notifications disabled (set PUSH_NOTIFICATIONS_ENABLED=true to enable)');
}

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

export type PushNotificationType = 
  | 'friend_request'
  | 'friend_accepted'
  | 'hangout_request'
  | 'hangout_accepted'
  | 'rsvp_invite'
  | 'event_join'
  | 'event_share'
  | 'availability_knock'
  | 'event_change'
  | 'friend_recommendation'
  | 'event_message'
  | 'rsvp_reminder'
  | 'event_reminder';

export interface PushNotificationPayload {
  type: PushNotificationType;
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  badgeCount?: number;
  data?: Record<string, unknown>;
  tag?: string;
}

// Total number of outstanding notifications for a user. This drives the app
// icon badge count and must mirror the aggregation used by GET /api/notifications.
export async function computeBadgeCount(userId: string): Promise<number> {
  try {
    const [
      hangoutRequests,
      acceptedHangouts,
      specificEvents,
      eventChanges,
      availabilityKnocks,
      eventJoins,
      eventShares,
      pendingRecommendations,
      friendRequests,
      acceptedFriends,
    ] = await Promise.all([
      storage.getHangoutRequests(userId),
      storage.getAcceptedHangoutRequests(userId),
      storage.getSpecificEventNotifications(userId),
      storage.getEventChangeNotifications(userId),
      storage.getAvailabilityKnocks(userId),
      storage.getEventJoinNotifications(userId),
      storage.getEventShareNotifications(userId),
      storage.getPendingRecommendations(userId),
      storage.getPendingFriendRequests(userId),
      storage.getAcceptedFriendNotifications(userId),
    ]);
    return (
      hangoutRequests.length +
      acceptedHangouts.length +
      specificEvents.length +
      eventChanges.length +
      availabilityKnocks.length +
      eventJoins.length +
      eventShares.length +
      pendingRecommendations.length +
      friendRequests.length +
      acceptedFriends.length
    );
  } catch (e) {
    console.error('Failed to compute badge count:', e);
    return 0;
  }
}

export async function sendPushNotification(
  userId: string,
  payload: PushNotificationPayload
): Promise<{ success: number; failed: number }> {
  if (!PUSH_ENABLED) return { success: 0, failed: 0 };
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.warn('VAPID keys not configured, skipping push notification');
    return { success: 0, failed: 0 };
  }

  const subscriptions = await storage.getPushSubscriptions(userId);
  
  if (subscriptions.length === 0) {
    return { success: 0, failed: 0 };
  }

  // Attach the recipient's current badge count so the service worker can set
  // the app-icon badge even when the app is closed (it can't authenticate a fetch).
  const badgeCount = await computeBadgeCount(userId);
  const payloadWithBadge = { ...payload, badgeCount };

  let success = 0;
  let failed = 0;

  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth
          }
        },
        JSON.stringify(payloadWithBadge)
      );
      success++;
    } catch (error: any) {
      console.error('Push notification failed:', error.message);
      failed++;
      
      // If subscription is no longer valid, remove it
      if (error.statusCode === 410 || error.statusCode === 404) {
        await storage.deletePushSubscription(sub.endpoint);
      }
    }
  }

  return { success, failed };
}

export async function sendPushNotificationToMultiple(
  userIds: string[],
  payload: PushNotificationPayload
): Promise<{ success: number; failed: number }> {
  if (!PUSH_ENABLED) return { success: 0, failed: 0 };
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.warn('VAPID keys not configured, skipping push notifications');
    return { success: 0, failed: 0 };
  }

  if (userIds.length === 0) {
    return { success: 0, failed: 0 };
  }

  const subscriptions = await storage.getAllPushSubscriptionsForUsers(userIds);
  
  if (subscriptions.length === 0) {
    return { success: 0, failed: 0 };
  }

  // Compute each recipient's badge count once, then reuse per subscription.
  const uniqueUserIds = Array.from(new Set(subscriptions.map((s) => s.userId)));
  const badgeCounts = new Map<string, number>();
  await Promise.all(
    uniqueUserIds.map(async (id) => {
      badgeCounts.set(id, await computeBadgeCount(id));
    })
  );

  let success = 0;
  let failed = 0;

  for (const sub of subscriptions) {
    try {
      const payloadWithBadge = { ...payload, badgeCount: badgeCounts.get(sub.userId) ?? 0 };
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth
          }
        },
        JSON.stringify(payloadWithBadge)
      );
      success++;
    } catch (error: any) {
      console.error('Push notification failed:', error.message);
      failed++;
      
      if (error.statusCode === 410 || error.statusCode === 404) {
        await storage.deletePushSubscription(sub.endpoint);
      }
    }
  }

  return { success, failed };
}

export function getVapidPublicKey(): string | undefined {
  return VAPID_PUBLIC_KEY;
}
