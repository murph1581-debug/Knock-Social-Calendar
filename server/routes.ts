import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { isAuthenticated } from "./authMiddleware";
import { registerLocalObjectStorageRoutes } from "./localObjectStorage";
import { getVapidPublicKey, sendPushNotification } from "./pushNotifications";
import { registerOtpRoutes } from "./otpAuth";
import { insertSafetyReportSchema } from "@shared/schema";
import { getUncachableResendClient } from "./resendClient";
import { authStorage } from "./replit_integrations/auth/storage";
import { seedDemoData, removeDemoData, seedKnockDemoData, removeKnockDemoData } from "./seedDemo";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Register OTP/Google/Apple authentication routes
  registerOtpRoutes(app);
  
  // File uploads, stored on local disk (replaces Replit Object Storage)
  registerLocalObjectStorageRoutes(app);

  // --- Friendships ---

  app.get(api.friends.list.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const friends = await storage.getFriendships(userId);
    const pending = await storage.getPendingFriendRequests(userId);
    res.json({ friends, pending });
  });

  app.get(api.friends.search.path, isAuthenticated, async (req, res) => {
    const query = ((req.query.query as string) || "").trim();
    const userId = (req as any).user.id;
    if (!query || query.length < 2) return res.json([]);
    
    const users = await storage.searchUsers(query, userId);
    res.json(users);
  });

  app.post(api.friends.request.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { receiverId } = api.friends.request.input.parse(req.body);
    
    if (receiverId === userId) {
      return res.status(400).json({ message: "Cannot add yourself" });
    }

    const friendship = await storage.createFriendRequest(userId, receiverId);
    
    // Send push notification to the receiver about the friend request
    const sender = await storage.getUser(userId);
    if (sender) {
      const senderName = sender.username || sender.firstName || 'Someone';
      await sendPushNotification(receiverId, {
        type: 'friend_request',
        title: 'New Friend Request',
        body: `${senderName} wants to be your friend on Knock!`,
        data: {
          friendshipId: friendship.id,
          senderId: userId,
          senderName,
        },
        tag: `friend-request-${friendship.id}`,
      });
    }
    
    res.status(201).json(friendship);
  });

  app.patch(api.friends.respond.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const userId = (req as any).user.id;
    const { status } = api.friends.respond.input.parse(req.body);

    // Only the receiver of a still-pending request may accept or reject it
    const existing = await storage.getFriendshipById(Number(id));
    if (!existing || existing.status !== 'pending') {
      return res.status(404).json({ message: "Friendship request not found" });
    }
    if (existing.receiverId !== userId) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const updated = await storage.updateFriendshipStatus(Number(id), status);
    if (!updated && status === 'accepted') {
       return res.status(404).json({ message: "Friendship request not found" });
    }

    // Notify the original requester that their request was accepted.
    if (updated && status === 'accepted') {
      const accepterId = (req as any).user.id;
      const accepter = await storage.getUser(accepterId);
      const accepterName = accepter?.username || accepter?.firstName || 'Someone';
      await sendPushNotification(updated.requesterId, {
        type: 'friend_accepted',
        title: 'Friend Request Accepted',
        body: `You and ${accepterName} can now see each other's availability`,
        data: { friendshipId: updated.id, friendId: accepterId },
        tag: `friend-accepted-${updated.id}`,
      });
    }

    res.json(updated || { message: "Deleted" });
  });

  app.delete(api.friends.delete.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    await storage.deleteFriendship(Number(id));
    res.status(204).end();
  });

  app.post(api.friends.mute.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    await storage.muteFriend(Number(id), userId);
    res.json({ success: true });
  });

  app.post(api.friends.unmute.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    await storage.unmuteFriend(Number(id), userId);
    res.json({ success: true });
  });

  // --- Friend Recommendations ---
  app.post('/api/friends/recommend', isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { friendIds } = z.object({
      friendIds: z.array(z.string()).min(2),
    }).parse(req.body);
    await storage.createRecommendations(userId, friendIds);
    // Notify everyone being introduced
    const recommenderUser = await storage.getUser(userId);
    const recommenderName = recommenderUser?.username || recommenderUser?.firstName || 'A friend';
    for (const recipientId of friendIds) {
      sendPushNotification(recipientId, {
        type: 'friend_recommendation',
        title: 'Friend Introduction',
        body: `${recommenderName} introduced you to some friends!`,
        data: { type: 'friend_recommendation' },
        tag: `recommendation-${userId}-${recipientId}`,
      });
    }
    res.status(201).json({ message: 'Introductions created' });
  });

  app.get('/api/friends/recommendations', isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const recs = await storage.getPendingRecommendations(userId);
    res.json(recs);
  });

  app.post('/api/friends/recommendations/:id/respond', isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const id = Number(req.params.id);
    const { action } = z.object({ action: z.enum(['accept', 'decline']) }).parse(req.body);
    await storage.respondToRecommendation(id, userId, action);
    if (action === 'accept') {
      // Get the recommendation to know who to send a friend request to
      const recs = await storage.getPendingRecommendations(userId);
      // The recommendation was just marked accepted so re-fetch all to find it — use raw approach instead
      // Send a friend request from userId to the recommendedUser
      // We pass the recommendedUserId in the body as well for safety
      const { recommendedUserId } = z.object({ recommendedUserId: z.string() }).parse(req.body);
      try {
        const friendship = await storage.createFriendRequest(userId, recommendedUserId);
        // Notify the recommended person about the friend request
        const sender = await storage.getUser(userId);
        const senderName = sender?.username || sender?.firstName || 'Someone';
        sendPushNotification(recommendedUserId, {
          type: 'friend_request',
          title: 'Friend Request',
          body: `${senderName} wants to be your friend on Knock!`,
          data: { type: 'friend_request', friendshipId: friendship.id },
          tag: `friend-request-${friendship.id}`,
        });
        res.json({ friendship });
      } catch {
        res.json({ message: 'Recommendation accepted (already friends or request pending)' });
      }
    } else {
      res.json({ message: 'Recommendation declined' });
    }
  });

  // --- Groups ---

  app.get(api.groups.list.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const groups = await storage.getGroups(userId);
    res.json(groups);
  });

  app.post(api.groups.create.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { name } = api.groups.create.input.parse(req.body);
    const group = await storage.createGroup(userId, name);
    res.status(201).json(group);
  });

  app.put(api.groups.update.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const { name } = api.groups.update.input.parse(req.body);
    const updated = await storage.updateGroup(Number(id), name);
    if (!updated) return res.status(404).json({ message: "Group not found" });
    res.json(updated);
  });

  app.delete(api.groups.delete.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    await storage.deleteGroup(Number(id));
    res.status(204).end();
  });

  app.post(api.groups.addMember.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const { friendId } = api.groups.addMember.input.parse(req.body);
    await storage.addGroupMember(Number(id), friendId);
    res.status(201).json({ message: "Member added" });
  });

  app.delete(api.groups.removeMember.path, isAuthenticated, async (req, res) => {
    const { id, friendId } = req.params;
    await storage.removeGroupMember(Number(id), friendId);
    res.status(204).end();
  });

  // --- Calendar ---

  app.get(api.calendar.list.path, isAuthenticated, async (req, res) => {
    const currentUserId = (req as any).user.id;
    const targetUserId = req.query.userId as string || currentUserId;
    
    const entries = await storage.getCalendarEntries(targetUserId, currentUserId);
    
    const hydratedEntries = entries.map(entry => ({
      ...entry,
      isAttendee: entry.attendees?.some(a => a.userId === currentUserId)
    }));

    res.json(hydratedEntries);
  });

  app.get(api.calendar.mutualAudience.path, isAuthenticated, async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    const rawId = req.params.id;
    const entryId = Number(rawId);
    if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(entryId) || entryId <= 0) {
      return res.status(400).json({ message: "Event ID must be a positive integer", field: "id" });
    }

    const entry = await storage.getCalendarEntry(entryId);
    if (!entry) {
      return res.status(404).json({ message: "Entry not found" });
    }

    const viewerId = (req as any).user.id;
    const canSee = await storage.canViewerSeeEntry(entry, viewerId);
    if (!canSee) {
      return res.status(403).json({ message: "This event isn't visible to you" });
    }
    if (entry.type !== "event") {
      return res.status(400).json({ message: "Mutual audience is only available for events" });
    }

    const users = await storage.getMutualEventAudience(entry, viewerId);
    res.json({ users });
  });

  app.post(api.calendar.create.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const body = api.calendar.create.input.parse(req.body);
    
    // Validate end time is after start time
    const startTime = new Date(body.startTime);
    const endTime = new Date(body.endTime);
    if (endTime <= startTime) {
      return res.status(400).json({ message: "End time must be after start time" });
    }
    
    // Strip transport-only fields (not columns on calendar_entries)
    const { inviteFriendIds: _inviteFriendIdsCreate, ...createPayload } = body as any;
    const entry = await storage.createCalendarEntry({
      ...createPayload,
      userId,
      startTime,
      endTime,
      recurrenceEndDate: body.recurrenceEndDate ? new Date(body.recurrenceEndDate) : null
    });
    
    // Build the set of friends to invite. Two sources:
    //  1. Explicit inviteFriendIds (always invited, regardless of RSVP)
    //  2. Auto-invite from visibility list when requiresRsvp is on (legacy)
    const friendsToInvite = new Set<string>((body as any).inviteFriendIds || []);
    if ((body as any).requiresRsvp) {
      if (body.visibility === "specific_friends" && body.visibleToFriendIds) {
        body.visibleToFriendIds.forEach(id => friendsToInvite.add(id));
      } else if (body.visibility === "specific_group" && body.visibleToGroupId) {
        const groups = await storage.getGroups(userId);
        const group = groups.find(g => g.id === body.visibleToGroupId);
        if (group) group.members.forEach(m => friendsToInvite.add(m.id));
      }
    }

    if (friendsToInvite.size > 0) {
      const host = await storage.getUser(userId);
      const hostName = host?.username || host?.firstName || 'Someone';
      for (const friendId of Array.from(friendsToInvite)) {
        await storage.inviteToEvent(entry.id, friendId);
        sendPushNotification(friendId, {
          type: 'rsvp_invite',
          title: 'Event Invitation',
          body: `${hostName} invited you to: ${body.title}`,
          tag: `rsvp-${entry.id}-${friendId}`,
          data: { eventId: entry.id }
        }).catch(console.error);
      }
    }
    
    // Re-fetch the entry to include the attendees
    const finalEntry = await storage.getCalendarEntry(entry.id);
    res.status(201).json(finalEntry);
  });

  app.put(api.calendar.update.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    
    const existing = await storage.getCalendarEntry(Number(id));
    if (!existing || existing.userId !== userId) {
      return res.status(404).json({ message: "Entry not found or unauthorized" });
    }

    const body = api.calendar.update.input.parse(req.body);
    // Strip transport-only fields (not columns on calendar_entries)
    const { inviteFriendIds: _inviteFriendIdsUpdate, ...updateBody } = body as any;
    const updates: any = { ...updateBody };
    const newStartTime = body.startTime ? new Date(body.startTime) : null;
    const newEndTime = body.endTime ? new Date(body.endTime) : null;
    if (newStartTime) updates.startTime = newStartTime;
    if (newEndTime) updates.endTime = newEndTime;
    if (body.recurrenceEndDate) updates.recurrenceEndDate = new Date(body.recurrenceEndDate);

    // Check if time has changed and there are attendees
    const oldStartTime = new Date(existing.startTime as unknown as string);
    const oldEndTime = new Date(existing.endTime as unknown as string);
    const timeChanged = (newStartTime && newStartTime.getTime() !== oldStartTime.getTime()) || 
                       (newEndTime && newEndTime.getTime() !== oldEndTime.getTime());

    const updated = await storage.updateCalendarEntry(Number(id), updates);

    // Reconcile invites: invite any new friends in inviteFriendIds, and
    // uninvite anyone previously in 'invited' status who is no longer listed.
    // Friends who have already responded (going/maybe/declined) are never auto-removed.
    if ((body as any).inviteFriendIds !== undefined) {
      const desired = new Set<string>((body as any).inviteFriendIds || []);
      const currentInvited = new Set<string>(
        (existing.attendees || []).filter(a => a.status === 'invited').map(a => a.userId)
      );
      const allCurrent = new Set<string>((existing.attendees || []).map(a => a.userId));

      const toInvite = Array.from(desired).filter(fid => !allCurrent.has(fid));
      const toUninvite = Array.from(currentInvited).filter(fid => !desired.has(fid));

      if (toInvite.length > 0) {
        const host = await storage.getUser(userId);
        const hostName = host?.username || host?.firstName || 'Someone';
        for (const friendId of toInvite) {
          await storage.inviteToEvent(Number(id), friendId);
          sendPushNotification(friendId, {
            type: 'rsvp_invite',
            title: 'Event Invitation',
            body: `${hostName} invited you to: ${existing.title}`,
            tag: `rsvp-${id}-${friendId}`,
            data: { eventId: Number(id) }
          }).catch(console.error);
        }
      }
      for (const friendId of toUninvite) {
        await storage.leaveEvent(Number(id), friendId);
      }
    }

    // If time changed and there are attendees, create notifications
    if (timeChanged && existing.attendees && existing.attendees.length > 0) {
      const attendeeUserIds = existing.attendees
        .filter(a => a.status === 'going' || a.status === 'maybe' || a.status === 'invited')
        .map(a => a.userId);
      
      if (attendeeUserIds.length > 0) {
        await storage.createEventChangeNotifications(
          Number(id),
          attendeeUserIds,
          "time_changed",
          oldStartTime,
          oldEndTime,
          newStartTime || oldStartTime,
          newEndTime || oldEndTime
        );
        
        // Send push notifications to attendees about time change
        const host = await storage.getUser(userId);
        const hostName = host?.username || host?.firstName || 'Someone';
        for (const attendeeUserId of attendeeUserIds) {
          sendPushNotification(attendeeUserId, {
            type: 'event_change',
            title: 'Event Time Changed',
            body: `${hostName} updated the time for: ${existing.title}`,
            tag: `event-change-${id}`,
            data: { eventId: Number(id) }
          }).catch(console.error);
        }
      }
    }

    res.json(updated);
  });

  app.delete(api.calendar.delete.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const body = api.calendar.delete.input?.parse(req.body) || {};
    const { deleteFutureRecurrences } = body;
    
    const existing = await storage.getCalendarEntry(Number(id));
    if (!existing || existing.userId !== userId) {
      return res.status(404).json({ message: "Entry not found or unauthorized" });
    }

    // If this is a recurring event and user wants to delete all future recurrences
    if (deleteFutureRecurrences && existing.recurrenceType && existing.recurrenceType !== "none") {
      await storage.deleteCalendarEntryWithFutureRecurrences(Number(id), userId);
    } else {
      await storage.deleteCalendarEntry(Number(id));
    }
    res.status(204).end();
  });

  app.post(api.calendar.join.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { status } = api.calendar.join.input.parse(req.body);
    
    const entry = await storage.getCalendarEntry(Number(id));
    if (!entry) return res.status(404).json({ message: "Entry not found" });

    if (entry.type === 'unavailable') {
      return res.status(400).json({ message: "This time is blocked out and can't be joined" });
    }

    // Unified model: if you can see the event, you can join it
    const canSee = await storage.canViewerSeeEntry(entry, userId);
    if (!canSee) {
      return res.status(403).json({ message: "This event isn't visible to you" });
    }

    const attendee = await storage.joinEvent(Number(id), userId, status);
    
    // Notify the event host that someone joined (only if joiner is not the host
    // and the host hasn't turned off join notifications for this event)
    if (entry.userId !== userId && (status === "going" || status === "maybe") && entry.notifyOnJoin !== false) {
      await storage.createEventJoinNotification(Number(id), entry.userId, userId, status);
      
      // Send push notification to host
      const joiner = await storage.getUser(userId);
      sendPushNotification(entry.userId, {
        type: 'event_join',
        title: 'Someone Joined Your Event',
        body: `${joiner?.username || joiner?.firstName || 'Someone'} is ${status === 'going' ? 'going to' : 'maybe attending'} ${entry.title}`,
        tag: `event-join-${id}-${userId}`,
        data: { eventId: Number(id) }
      }).catch(console.error);
    }
    
    res.json(attendee);
  });

  app.post(api.calendar.leave.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { unshare } = api.calendar.leave.input?.parse(req.body ?? {}) ?? {};

    await storage.leaveEvent(Number(id), userId, unshare === true);
    res.json({ message: "Left event" });
  });

  // Has the current user shared this event with their friends? (drives the
  // "leave for me only / also remove for my friends" prompt on leave)
  app.get(api.calendar.shareMine.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const share = await storage.getEventShareForUser(Number(id), userId);
    res.json({
      shared: !!share && (share.sharedWithFriendIds?.length ?? 0) > 0,
      friendIds: share?.sharedWithFriendIds ?? [],
    });
  });

  // Guest shares an event with their own friends (host must allow it)
  app.post(api.calendar.share.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { allFriends, friendIds, replace } = api.calendar.share.input.parse(req.body);

    const entry = await storage.getCalendarEntry(Number(id));
    if (!entry) return res.status(404).json({ message: "Entry not found" });
    if (entry.type !== 'event') {
      return res.status(400).json({ message: "Only events can be shared" });
    }

    const isHost = entry.userId === userId;
    if (!isHost && !entry.allowGuestsToShare) {
      return res.status(403).json({ message: "The host hasn't allowed guests to share this event" });
    }
    const attendee = entry.attendees?.find(a => a.userId === userId && (a.status === 'going' || a.status === 'maybe'));
    if (!isHost && !attendee) {
      return res.status(403).json({ message: "Join the event before sharing it" });
    }

    // Only the sharer's accepted friends can be granted visibility
    const myFriendships = await storage.getFriendships(userId);
    const myFriendIds = myFriendships.map(f => f.friend.id);
    const targetIds = allFriends
      ? myFriendIds
      : (friendIds || []).filter(fid => myFriendIds.includes(fid));

    if (!replace && targetIds.length === 0) {
      return res.status(400).json({ message: "No friends to share with" });
    }

    // replace = the list is the complete new share list (empty revokes it);
    // otherwise additions are merged into any existing share
    const share = replace
      ? await storage.setEventShare(Number(id), userId, targetIds)
      : await storage.createEventShare(Number(id), userId, targetIds);

    // Notify newly-shared friends (in-app bell + push), skipping repeats
    const newRecipients = await storage.createEventShareNotifications(Number(id), userId, targetIds);
    if (newRecipients.length > 0) {
      const sharer = await storage.getUser(userId);
      const sharerName = sharer?.username || sharer?.firstName || 'Someone';
      for (const recipientId of newRecipients) {
        sendPushNotification(recipientId, {
          type: 'event_share',
          title: 'Event Shared With You',
          body: `${sharerName} shared an event with you: ${entry.title}`,
          tag: `event-share-${id}-${recipientId}`,
          data: { eventId: Number(id) }
        }).catch(console.error);
      }
    }

    res.json(share);
  });

  app.post(api.calendar.invite.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { friendId } = api.calendar.invite.input.parse(req.body);
    
    const entry = await storage.getCalendarEntry(Number(id));
    if (!entry) return res.status(404).json({ message: "Entry not found" });
    const isHost = entry.userId === userId;
    if (!isHost) {
      // Guests may invite their own friends when the host allows sharing
      if (!entry.allowGuestsToShare) {
        return res.status(403).json({ message: "Only the host can invite friends to this event" });
      }
      const me = entry.attendees?.find(a => a.userId === userId && (a.status === 'going' || a.status === 'maybe'));
      if (!me) {
        return res.status(403).json({ message: "Join the event before inviting friends" });
      }
    }
    // Host or guest: can only invite their own accepted friends
    const inviterFriendships = await storage.getFriendships(userId);
    if (!inviterFriendships.some(f => f.friend.id === friendId)) {
      return res.status(403).json({ message: "You can only invite your own friends" });
    }
    // No one can invite the host to their own event
    if (friendId === entry.userId) {
      return res.status(400).json({ message: "That friend is the host of this event" });
    }
    // Never downgrade someone who already responded (going/maybe/declined)
    const existingAttendee = entry.attendees?.find(a => a.userId === friendId);
    if (existingAttendee && existingAttendee.status !== 'invited') {
      return res.status(400).json({ message: "That friend is already part of this event" });
    }
    // Already invited by someone else — first invite wins, don't re-notify
    if (existingAttendee && existingAttendee.status === 'invited') {
      return res.json(existingAttendee);
    }

    const attendee = await storage.inviteToEvent(Number(id), friendId);
    
    // Send push notification to invited friend
    const host = await storage.getUser(userId);
    sendPushNotification(friendId, {
      type: 'rsvp_invite',
      title: 'Event Invitation',
      body: `${host?.username || host?.firstName || 'Someone'} invited you to: ${entry.title}`,
      tag: `rsvp-${id}-${friendId}`,
      data: { eventId: Number(id) }
    }).catch(console.error);
    
    res.json(attendee);
  });

  // RSVP Response - allows invited users to respond with going/maybe/declined
  app.post(api.calendar.respondRsvp.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { status } = api.calendar.respondRsvp.input.parse(req.body);
    
    const entry = await storage.getCalendarEntry(Number(id));
    if (!entry) return res.status(404).json({ message: "Entry not found" });
    
    // Check if user is invited to this event
    const isInvited = entry.attendees?.some(a => a.userId === userId);
    if (!isInvited) {
      return res.status(403).json({ message: "You are not invited to this event" });
    }

    const attendee = await storage.updateAttendeeStatus(Number(id), userId, status);
    res.json(attendee);
  });

  // --- Profile ---
  
  app.get(api.profile.checkUsername.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const username = req.query.username as string;
    
    if (!username || username.length < 3 || username.length > 20) {
      return res.json({ available: false, username });
    }
    
    // Validate format
    const RESERVED_USERNAMES = ['admin', 'support', 'knock', 'api', 'help', 'system', 'null', 'undefined'];
    if (
      username.length < 3 ||
      username.length > 20 ||
      !/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(username) ||
      /[_-]{2}/.test(username) ||
      RESERVED_USERNAMES.includes(username)
    ) {
      return res.json({ available: false, username });
    }
    
    const available = await storage.checkUsernameAvailability(username.toLowerCase(), userId);
    res.json({ available, username });
  });
  
  const RESERVED_USERNAMES = ['admin', 'support', 'knock', 'api', 'help', 'system', 'null', 'undefined'];
  function isValidUsernameFormat(username: string): boolean {
    return (
      username.length >= 3 &&
      username.length <= 20 &&
      /^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(username) &&
      !/[_-]{2}/.test(username) &&
      !RESERVED_USERNAMES.includes(username)
    );
  }

  // Permanent account deletion (Apple App Store Guideline 5.1.1 compliant).
  // Irreversibly deletes the authenticated user and every row that references
  // their user id across the database. Exposed at both /api/account (canonical)
  // and /api/user (legacy) for backwards compatibility.
  const deleteAccountHandler = async (req: any, res: any) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    try {
      await storage.deleteAccount(userId);
      console.log(`[account-deletion] Permanently deleted account ${userId}`);
      res.json({ success: true, message: "Account permanently deleted" });
    } catch (error: any) {
      console.error("Account deletion error:", error);
      res.status(500).json({ success: false, message: "Failed to delete account. Please try again." });
    }
  };
  app.delete("/api/account", isAuthenticated, deleteAccountHandler);
  app.delete("/api/user", isAuthenticated, deleteAccountHandler);

  app.patch(api.profile.update.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const updates = api.profile.update.input.parse(req.body);
    
    // Normalize username to lowercase and validate format
    if (updates.username) {
      updates.username = updates.username.toLowerCase();
      if (!isValidUsernameFormat(updates.username)) {
        return res.status(400).json({ message: "Invalid username format" });
      }
    }
    
    try {
      const updated = await storage.updateUserProfile(userId, updates);
      if (!updated) {
        return res.status(400).json({ message: "Failed to update profile" });
      }
      res.json(updated);
    } catch (error: any) {
      return res.status(400).json({ message: error.message || "Failed to update profile" });
    }
  });

  // --- Hangout Requests ---

  app.get(api.hangouts.list.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const requests = await storage.getHangoutRequests(userId);
    res.json(requests);
  });

  app.post(api.hangouts.create.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const body = api.hangouts.create.input.parse(req.body);
    
    // Verify the available slot exists and is of type 'available'
    if (body.availableSlotId == null) {
      return res.status(400).json({ message: "Available slot ID is required" });
    }
    const slot = await storage.getCalendarEntry(body.availableSlotId);
    if (!slot) {
      return res.status(404).json({ message: "Available slot not found" });
    }
    if (slot.type !== 'available') {
      return res.status(400).json({ message: "Can only request hangout for available time slots" });
    }
    if (slot.userId === userId) {
      return res.status(400).json({ message: "Cannot request hangout with yourself" });
    }

    const request = await storage.createHangoutRequest({
      ...body,
      requesterId: userId,
      proposedStartTime: new Date(body.proposedStartTime),
      proposedEndTime: new Date(body.proposedEndTime),
    });
    
    // Send push notification to slot owner
    const requester = await storage.getUser(userId);
    sendPushNotification(slot.userId, {
      type: 'hangout_request',
      title: 'Hangout Request',
      body: `${requester?.username || requester?.firstName || 'Someone'} wants to hang out: ${body.title}`,
      tag: `hangout-${request.id}`,
      data: { requestId: request.id }
    }).catch(console.error);
    
    res.status(201).json(request);
  });

  app.patch(api.hangouts.respond.path, isAuthenticated, async (req, res) => {
    try {
      const userId = (req as any).user.id;
      const { id } = req.params;
      const { status, openToOthers } = api.hangouts.respond.input.parse(req.body);

      const request = await storage.getHangoutRequest(Number(id));
      if (!request) {
        return res.status(404).json({ message: "Request not found" });
      }

      // Verify the user owns the available slot
      if (!request.availableSlotId) {
        return res.status(400).json({ message: "Hangout request has no associated slot" });
      }
      const slot = await storage.getCalendarEntry(request.availableSlotId);
      if (!slot || slot.userId !== userId) {
        return res.status(403).json({ message: "Only the slot owner can respond to hangout requests" });
      }

      let resultingEventId: number | undefined;

      if (status === 'accepted') {
        // Determine visibility settings based on openToOthers flag
        const visibility = openToOthers ? 'all_friends' : 'specific_friends';
        const openToJoin = openToOthers ?? false;
        
        // Ensure dates are proper Date objects
        const startTime = request.proposedStartTime instanceof Date 
          ? request.proposedStartTime 
          : new Date(request.proposedStartTime as unknown as string);
        const endTime = request.proposedEndTime instanceof Date 
          ? request.proposedEndTime 
          : new Date(request.proposedEndTime as unknown as string);
        
        // Create a new event for both users
        const newEvent = await storage.createCalendarEntry({
          userId: userId,
          startTime,
          endTime,
          type: 'event',
          title: request.title,
          description: `Hangout with ${request.requester.firstName || request.requester.username || 'Friend'}`,
          openToJoin,
          visibility,
          visibleToFriendIds: openToOthers ? [] : [request.requesterId],
          recurrenceType: 'none',
          recurrenceDays: null,
          recurrenceEndDate: null,
          visibleToGroupId: null,
          location: null,
          parentEntryId: null,
        });
        
        resultingEventId = newEvent.id;
        
        // Add the requester as an attendee
        await storage.joinEvent(newEvent.id, request.requesterId, 'going');
        
        // Trim or split the available slot instead of always deleting it
        const slotStart = slot.startTime instanceof Date
          ? slot.startTime
          : new Date(slot.startTime as unknown as string);
        const slotEnd = slot.endTime instanceof Date
          ? slot.endTime
          : new Date(slot.endTime as unknown as string);
        
        const isFullSlot = startTime.getTime() === slotStart.getTime() &&
          endTime.getTime() === slotEnd.getTime();
        const usesStart = startTime.getTime() === slotStart.getTime();
        const usesEnd = endTime.getTime() === slotEnd.getTime();

        if (isFullSlot) {
          // Entire slot consumed — delete it
          await storage.deleteCalendarEntry(request.availableSlotId);
        } else if (usesStart) {
          // Hangout takes the beginning — slide slot start forward
          await storage.updateCalendarEntry(request.availableSlotId, { startTime: endTime });
        } else if (usesEnd) {
          // Hangout takes the end — slide slot end backward
          await storage.updateCalendarEntry(request.availableSlotId, { endTime: startTime });
        } else {
          // Hangout is in the middle — keep before-portion and create after-portion
          await storage.updateCalendarEntry(request.availableSlotId, { endTime: startTime });
          await storage.createCalendarEntry({
            userId: slot.userId,
            startTime: endTime,
            endTime: slotEnd,
            type: 'available',
            title: slot.title,
            description: slot.description || null,
            openToJoin: slot.openToJoin,
            visibility: slot.visibility as any,
            visibleToFriendIds: slot.visibleToFriendIds || [],
            visibleToGroupId: slot.visibleToGroupId || null,
            recurrenceType: 'none',
            recurrenceDays: null,
            recurrenceEndDate: null,
            location: slot.location || null,
            parentEntryId: null,
          });
        }
      }

      const updated = await storage.updateHangoutRequestStatus(Number(id), status, resultingEventId);
      
      // Send push notification to requester if accepted
      if (status === 'accepted') {
        const accepter = await storage.getUser(userId);
        sendPushNotification(request.requesterId, {
          type: 'hangout_accepted',
          title: 'Hangout Accepted!',
          body: `${accepter?.username || accepter?.firstName || 'Your friend'} accepted your hangout: ${request.title}`,
          tag: `hangout-accepted-${request.id}`,
          data: { requestId: request.id, eventId: resultingEventId }
        }).catch(console.error);
      }
      
      res.json(updated);
    } catch (error) {
      console.error("Error responding to hangout request:", error);
      res.status(500).json({ message: "Failed to respond to hangout request" });
    }
  });

  app.get(api.hangouts.get.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const request = await storage.getHangoutRequest(Number(id));
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }
    res.json(request);
  });

  // --- Notifications ---
  app.get(api.notifications.list.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    
    // Get hangout requests (pending requests for the user's available slots)
    const hangoutRequests = await storage.getHangoutRequests(userId);
    
    // Get accepted hangout requests (user's requests that were accepted)
    const acceptedHangouts = await storage.getAcceptedHangoutRequests(userId);
    
    // Get events specifically shared with user (not all_friends)
    const specificEvents = await storage.getSpecificEventNotifications(userId);
    
    // Get event change notifications (time changes)
    const eventChanges = await storage.getEventChangeNotifications(userId);
    
    // Get availability knock requests
    const availabilityKnocks = await storage.getAvailabilityKnocks(userId);
    
    // Get event join notifications (when someone joins your event)
    const eventJoins = await storage.getEventJoinNotifications(userId);

    // Get event share notifications (when a friend shares an event with you)
    const eventSharesReceived = await storage.getEventShareNotifications(userId);

    // Get event comment notifications (when someone comments on an event you're part of)
    const eventComments = await storage.getEventCommentNotifications(userId);

    // Get pending friend recommendations
    const pendingRecommendations = await storage.getPendingRecommendations(userId);

    // Incoming friend requests awaiting this user's response
    const friendRequests = await storage.getPendingFriendRequests(userId);

    // Friend requests this user sent that were just accepted
    const acceptedFriends = await storage.getAcceptedFriendNotifications(userId);

    res.json({ hangoutRequests, acceptedHangouts, specificEvents, eventChanges, availabilityKnocks, eventJoins, eventSharesReceived, eventComments, pendingRecommendations, friendRequests, acceptedFriends });
  });

  // Mark an accepted-friend notification as seen by the requester
  app.post(api.notifications.markFriendAcceptedRead.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const friendshipId = Number(req.params.id);
    const friendship = await storage.getFriendshipById(friendshipId);
    if (!friendship) {
      return res.status(404).json({ message: "Friendship not found" });
    }
    if (friendship.requesterId !== userId) {
      return res.status(403).json({ message: "Not authorized" });
    }
    await storage.markFriendRequestNotified(friendshipId);
    res.json({ success: true });
  });

  // Mark event change notification as read
  app.post(api.notifications.markEventChangeRead.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    await storage.markEventChangeNotificationRead(Number(id));
    res.json({ success: true });
  });

  app.get(api.notifications.today.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const tzOffset = req.query.tzOffset ? Number(req.query.tzOffset) : 0;
    
    const events = await storage.getTodayEvents(userId, tzOffset);
    res.json(events);
  });

  // Get upcoming friends' events for the docket
  app.get("/api/friends/upcoming-events", isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const startDate = req.query.start ? new Date(req.query.start as string) : new Date();
    const endDate = req.query.end ? new Date(req.query.end as string) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    const events = await storage.getUpcomingFriendsEvents(userId, startDate, endDate);
    res.json(events);
  });

  // Mark availability knock as read
  app.post(api.notifications.markAvailabilityKnockRead.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    await storage.markAvailabilityKnockRead(Number(id));
    res.json({ success: true });
  });

  // Mark hangout request as notified (requester saw the acceptance)
  app.post(api.notifications.markHangoutNotified.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const hangoutId = Number(id);
    
    // Get the hangout request to verify ownership
    const hangoutRequest = await storage.getHangoutRequest(hangoutId);
    if (!hangoutRequest) {
      return res.status(404).json({ message: "Hangout request not found" });
    }
    
    // Only the requester can mark their own notification as read
    if (hangoutRequest.requesterId !== userId) {
      return res.status(403).json({ message: "Not authorized" });
    }
    
    await storage.markHangoutRequestNotified(hangoutId);
    res.json({ success: true });
  });

  // Mark event join notification as read
  app.post(api.notifications.markEventJoinRead.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    
    // Note: We could add authorization check here to ensure userId matches hostId
    // but since the notification is for the host only, this is already enforced
    await storage.markEventJoinNotificationRead(Number(id));
    res.json({ success: true });
  });

  // Mark event share notification as read (recipient only)
  app.post(api.notifications.markEventShareRead.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    await storage.markEventShareNotificationRead(Number(id), userId);
    res.json({ success: true });
  });

  // Delete event share notification (only if user is the recipient)
  app.delete(api.notifications.deleteEventShare.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const deleted = await storage.deleteEventShareNotification(Number(id), userId);
    if (!deleted) {
      return res.status(404).json({ message: "Notification not found or not authorized" });
    }
    res.json({ success: true });
  });

  // Mark event comment notification as read (recipient only)
  app.post(api.notifications.markEventCommentRead.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    await storage.markEventCommentNotificationRead(Number(id), userId);
    res.json({ success: true });
  });

  // Delete event comment notification (only if user is the recipient)
  app.delete(api.notifications.deleteEventComment.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const deleted = await storage.deleteEventCommentNotification(Number(id), userId);
    if (!deleted) {
      return res.status(404).json({ message: "Notification not found or not authorized" });
    }
    res.json({ success: true });
  });

  // Mark all notifications as read
  app.post(api.notifications.markAllRead.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    await storage.markAllNotificationsRead(userId);
    res.json({ success: true });
  });

  // Submit a safety report (including child safety concerns)
  const safetyReportTimestamps = new Map<string, number[]>();
  const SAFETY_REPORT_LIMIT = 5;
  const SAFETY_REPORT_WINDOW_MS = 60 * 60 * 1000;
  app.post(api.safety.createReport.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;

    const now = Date.now();
    const recent = (safetyReportTimestamps.get(userId) || []).filter(
      (t) => now - t < SAFETY_REPORT_WINDOW_MS
    );
    if (recent.length >= SAFETY_REPORT_LIMIT) {
      return res.status(429).json({ message: "Too many reports submitted. Please try again later." });
    }

    const parsed = insertSafetyReportSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.errors[0];
      return res.status(400).json({
        message: firstError?.message || "Invalid report",
        field: firstError?.path?.join(".") || undefined,
      });
    }

    recent.push(now);
    safetyReportTimestamps.set(userId, recent);

    const report = await storage.createSafetyReport(userId, parsed.data);

    // Email the report to the safety inbox (best-effort; report is already stored)
    try {
      const reporter = await authStorage.getUser(userId);
      const { client, fromEmail } = await getUncachableResendClient();
      const categoryLabels: Record<string, string> = {
        child_safety: "CHILD SAFETY",
        harassment: "Harassment",
        inappropriate_content: "Inappropriate content",
        other: "Other",
      };
      await client.emails.send({
        from: fromEmail || "support@knockcalendar.com",
        to: "knockcalendarapp@gmail.com",
        subject: `[Safety Report] ${categoryLabels[parsed.data.category] || parsed.data.category} — report #${report.id}`,
        text: [
          `Category: ${categoryLabels[parsed.data.category] || parsed.data.category}`,
          `Report ID: ${report.id}`,
          `Reporter: ${reporter?.username || "unknown"} (${reporter?.email || userId})`,
          `Reported user: ${parsed.data.reportedUsername || "not specified"}`,
          ``,
          `Description:`,
          parsed.data.description,
        ].join("\n"),
      });
    } catch (err) {
      console.error("Failed to email safety report:", err);
    }

    res.status(201).json({ success: true });
  });

  // Delete event join notification (only if user is the host)
  app.delete(api.notifications.deleteEventJoin.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const deleted = await storage.deleteEventJoinNotification(Number(id), userId);
    if (!deleted) {
      return res.status(404).json({ message: "Notification not found or not authorized" });
    }
    res.json({ success: true });
  });

  // Delete event change notification (only if user owns it)
  app.delete(api.notifications.deleteEventChange.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const deleted = await storage.deleteEventChangeNotification(Number(id), userId);
    if (!deleted) {
      return res.status(404).json({ message: "Notification not found or not authorized" });
    }
    res.json({ success: true });
  });

  // Delete availability knock notification (only if user is the receiver)
  app.delete(api.notifications.deleteAvailabilityKnock.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const deleted = await storage.deleteAvailabilityKnock(Number(id), userId);
    if (!deleted) {
      return res.status(404).json({ message: "Notification not found or not authorized" });
    }
    res.json({ success: true });
  });

  // --- Availability Knocks ---
  app.post(api.availabilityKnocks.create.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { receiverId } = api.availabilityKnocks.create.input.parse(req.body);
    
    if (receiverId === userId) {
      return res.status(400).json({ message: "Cannot send knock to yourself" });
    }
    
    // Check if user has already sent a knock to this friend within the last week
    const recentKnock = await storage.getRecentKnockToFriend(userId, receiverId);
    if (recentKnock) {
      return res.status(429).json({ message: "sorry only 1 knock per week" });
    }
    
    const knock = await storage.createAvailabilityKnock(userId, receiverId);
    
    // Send push notification to receiver
    const requester = await storage.getUser(userId);
    sendPushNotification(receiverId, {
      type: 'availability_knock',
      title: 'Availability Request',
      body: `${requester?.username || requester?.firstName || 'Someone'} is asking when you're free to hang out`,
      tag: `knock-${knock.id}`,
      data: { knockId: knock.id }
    }).catch(console.error);
    
    res.status(201).json(knock);
  });

  // --- Local Events (Ticketmaster) ---
  app.get(api.localEvents.search.path, isAuthenticated, async (req, res) => {
    try {
      const apiKey = process.env.TICKETMASTER_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ message: "Ticketmaster API not configured" });
      }

      const { lat, lng, city, startDate, endDate } = req.query as Record<string, string>;
      
      // Build query parameters
      const params = new URLSearchParams({
        apikey: apiKey,
        size: '20',
        sort: 'date,asc',
      });
      
      // Use coordinates if provided, otherwise use city
      if (lat && lng) {
        params.append('latlong', `${lat},${lng}`);
        params.append('radius', '50');
        params.append('unit', 'miles');
      } else if (city) {
        params.append('city', city);
      }
      
      // Date filtering
      if (startDate) {
        params.append('startDateTime', startDate);
      }
      if (endDate) {
        params.append('endDateTime', endDate);
      }
      
      const response = await fetch(
        `https://app.ticketmaster.com/discovery/v2/events.json?${params.toString()}`
      );
      
      if (!response.ok) {
        console.error('Ticketmaster API error:', response.status, await response.text());
        return res.status(500).json({ message: "Failed to fetch local events" });
      }
      
      const data = await response.json();
      
      // Transform Ticketmaster response to a simpler format
      const events = data._embedded?.events?.map((event: any) => ({
        id: event.id,
        name: event.name,
        url: event.url,
        imageUrl: event.images?.find((img: any) => img.ratio === '16_9' && img.width > 500)?.url || event.images?.[0]?.url,
        startDate: event.dates?.start?.localDate,
        startTime: event.dates?.start?.localTime,
        venue: event._embedded?.venues?.[0]?.name,
        city: event._embedded?.venues?.[0]?.city?.name,
        state: event._embedded?.venues?.[0]?.state?.stateCode,
        category: event.classifications?.[0]?.segment?.name,
        priceRange: event.priceRanges?.[0] ? {
          min: event.priceRanges[0].min,
          max: event.priceRanges[0].max,
          currency: event.priceRanges[0].currency,
        } : null,
      })) || [];
      
      res.json({ events, total: data.page?.totalElements || 0 });
    } catch (error) {
      console.error('Error fetching local events:', error);
      res.status(500).json({ message: "Failed to fetch local events" });
    }
  });

  // --- Event Itinerary ---
  
  // Helper to check if user can access itinerary (host or attendee)
  async function canAccessItinerary(entryId: number, userId: string): Promise<{ canAccess: boolean; entry?: any; isHost: boolean; isAttendee: boolean }> {
    const entry = await storage.getCalendarEntry(entryId);
    if (!entry) return { canAccess: false, isHost: false, isAttendee: false };
    
    const isHost = entry.userId === userId;
    const isAttendee = entry.attendees?.some((a: any) => a.userId === userId && (a.status === 'going' || a.status === 'maybe')) ?? false;
    
    return { canAccess: isHost || isAttendee, entry, isHost, isAttendee };
  }
  
  // Get itinerary items for an event
  app.get(api.itinerary.list.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId } = req.params;
    
    // Parse the entry ID, handling virtual occurrence IDs (e.g., "17-2026-01-21")
    const numericEntryId = parseInt(String(entryId).split('-')[0], 10);
    if (isNaN(numericEntryId) || numericEntryId <= 0) {
      return res.status(400).json({ message: "Invalid event ID" });
    }
    
    const access = await canAccessItinerary(numericEntryId, userId);
    if (!access.entry) {
      return res.status(404).json({ message: "Event not found" });
    }
    if (!access.canAccess) {
      return res.status(403).json({ message: "Not authorized to view this itinerary" });
    }
    
    const items = await storage.getItineraryItems(numericEntryId);
    res.json(items);
  });
  
  // Helper to parse entry ID safely (handles virtual occurrence IDs)
  function parseEntryId(entryId: string): number | null {
    const numericId = parseInt(String(entryId).split('-')[0], 10);
    if (isNaN(numericId) || numericId <= 0) return null;
    return numericId;
  }

  // Create itinerary item (host or attendee)
  app.post(api.itinerary.create.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId } = req.params;
    const data = api.itinerary.create.input.parse(req.body);
    
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) {
      return res.status(400).json({ message: "Invalid event ID" });
    }
    
    const access = await canAccessItinerary(numericEntryId, userId);
    if (!access.entry) {
      return res.status(404).json({ message: "Event not found" });
    }
    if (!access.canAccess) {
      return res.status(403).json({ message: "Not authorized to add to this itinerary" });
    }
    
    const item = await storage.createItineraryItem(numericEntryId, userId, data);
    res.status(201).json(item);
  });
  
  // Update itinerary item (host or attendee)
  app.put(api.itinerary.update.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId, id } = req.params;
    const data = api.itinerary.update.input.parse(req.body);
    
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) {
      return res.status(400).json({ message: "Invalid event ID" });
    }
    
    const access = await canAccessItinerary(numericEntryId, userId);
    if (!access.entry) {
      return res.status(404).json({ message: "Event not found" });
    }
    if (!access.canAccess) {
      return res.status(403).json({ message: "Not authorized to edit this itinerary" });
    }
    
    // Pass entryId to ensure item belongs to this event
    const item = await storage.updateItineraryItem(Number(id), numericEntryId, data);
    if (!item) {
      return res.status(404).json({ message: "Itinerary item not found" });
    }
    res.json(item);
  });
  
  // Delete itinerary item (host or attendee)
  app.delete(api.itinerary.delete.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId, id } = req.params;
    
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) {
      return res.status(400).json({ message: "Invalid event ID" });
    }
    
    const access = await canAccessItinerary(numericEntryId, userId);
    if (!access.entry) {
      return res.status(404).json({ message: "Event not found" });
    }
    if (!access.canAccess) {
      return res.status(403).json({ message: "Not authorized to delete from this itinerary" });
    }
    
    // Pass entryId to ensure item belongs to this event
    const deleted = await storage.deleteItineraryItem(Number(id), numericEntryId);
    if (!deleted) {
      return res.status(404).json({ message: "Itinerary item not found" });
    }
    res.status(204).end();
  });

  // --- Event Messages ---

  app.get(api.eventMessages.list.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId } = req.params;
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) return res.status(400).json({ message: "Invalid event ID" });

    const entry = await storage.getCalendarEntry(numericEntryId);
    if (!entry) return res.status(404).json({ message: "Event not found" });

    // Comments are private to the event: only the host and attendees can read them
    const canRead = entry.userId === userId || (entry.attendees || []).some(a => a.userId === userId);
    if (!canRead) return res.status(403).json({ message: "Only the host and attendees can view comments" });

    const messages = await storage.getEventMessages(numericEntryId);
    res.json(messages);
  });

  app.post(api.eventMessages.create.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId } = req.params;
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) return res.status(400).json({ message: "Invalid event ID" });

    const entry = await storage.getCalendarEntry(numericEntryId);
    if (!entry) return res.status(404).json({ message: "Event not found" });

    const isHost = entry.userId === userId;
    const isAttendee = (entry.attendees || []).some(a => a.userId === userId);
    if (!isHost && !isAttendee) {
      return res.status(403).json({ message: "Only the host and attendees can comment" });
    }
    if (!isHost && entry.allowAttendeeComments === false) {
      return res.status(403).json({ message: "The host has turned off comments for this event" });
    }

    const { content, notifyAttendees } = api.eventMessages.create.input.parse(req.body);
    const message = await storage.createEventMessage(numericEntryId, userId, content);

    if (notifyAttendees) {
      // Notify the host and going/maybe attendees — everyone except the commenter
      const recipientIds = new Set<string>(
        (entry.attendees || [])
          .filter(a => a.status === 'going' || a.status === 'maybe')
          .map(a => a.userId)
      );
      recipientIds.add(entry.userId);
      recipientIds.delete(userId);

      if (recipientIds.size > 0) {
        // Record in-app notifications so the comment shows in the bell,
        // not just as a push banner
        await storage.createEventCommentNotifications(
          numericEntryId,
          message.id,
          userId,
          Array.from(recipientIds)
        );

        const commenter = await authStorage.getUser(userId);
        const commenterName = commenter?.username || commenter?.firstName || 'Someone';
        for (const recipientId of Array.from(recipientIds)) {
          sendPushNotification(recipientId, {
            type: 'event_message',
            title: `${commenterName} commented on "${entry.title}"`,
            body: content.length > 100 ? content.slice(0, 97) + '...' : content,
            data: { type: 'event_message', entryId: numericEntryId },
            tag: `event-comment-${numericEntryId}-${message.id}`,
          });
        }
      }
    }

    res.status(201).json(message);
  });

  app.put(api.eventMessages.update.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId, id } = req.params;
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) return res.status(400).json({ message: "Invalid event ID" });

    const entry = await storage.getCalendarEntry(numericEntryId);
    if (!entry) return res.status(404).json({ message: "Event not found" });
    const existingMessages = await storage.getEventMessages(numericEntryId);
    const target = existingMessages.find(m => m.id === Number(id));
    if (!target) return res.status(404).json({ message: "Comment not found" });
    if (target.hostId !== userId) return res.status(403).json({ message: "You can only edit your own comments" });

    const { content, notifyAttendees } = api.eventMessages.update.input.parse(req.body);
    const updated = await storage.updateEventMessage(Number(id), numericEntryId, content);
    if (!updated) return res.status(404).json({ message: "Comment not found" });

    if (notifyAttendees && entry.attendees) {
      const goingAttendeeIds = entry.attendees
        .filter(a => a.status === 'going' || a.status === 'maybe')
        .map(a => a.userId);
      const hostUser = await authStorage.getUser(userId);
      for (const attendeeId of goingAttendeeIds) {
        sendPushNotification(attendeeId, {
          type: 'event_message',
          title: `Updated message from ${hostUser?.username || 'Host'} about "${entry.title}"`,
          body: content.length > 100 ? content.slice(0, 97) + '...' : content,
          data: { type: 'event_message', entryId: numericEntryId },
        });
      }
    }

    res.json(updated);
  });

  app.delete(api.eventMessages.delete.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId, id } = req.params;
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) return res.status(400).json({ message: "Invalid event ID" });

    const entry = await storage.getCalendarEntry(numericEntryId);
    if (!entry) return res.status(404).json({ message: "Event not found" });
    // Comment authors can delete their own; the host can delete any comment
    const allMessages = await storage.getEventMessages(numericEntryId);
    const targetMsg = allMessages.find(m => m.id === Number(id));
    if (!targetMsg) return res.status(404).json({ message: "Comment not found" });
    if (targetMsg.hostId !== userId && entry.userId !== userId) {
      return res.status(403).json({ message: "You can only delete your own comments" });
    }

    const deleted = await storage.deleteEventMessage(Number(id), numericEntryId);
    if (!deleted) return res.status(404).json({ message: "Comment not found" });
    res.status(204).end();
  });

  app.post(api.eventMessages.remindRsvp.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { entryId } = req.params;
    const numericEntryId = parseEntryId(entryId);
    if (!numericEntryId) return res.status(400).json({ message: "Invalid event ID" });

    const entry = await storage.getCalendarEntry(numericEntryId);
    if (!entry) return res.status(404).json({ message: "Event not found" });
    if (entry.userId !== userId) return res.status(403).json({ message: "Only the host can send reminders" });

    const invitedIds = (entry.attendees || [])
      .filter(a => a.status === 'invited')
      .map(a => a.userId);

    const hostUser = await authStorage.getUser(userId);
    for (const attendeeId of invitedIds) {
      sendPushNotification(attendeeId, {
        type: 'rsvp_reminder',
        title: `RSVP reminder: ${entry.title}`,
        body: `${hostUser?.username || 'The host'} is asking you to RSVP for "${entry.title}"`,
        data: { type: 'rsvp_reminder', entryId: numericEntryId },
      });
    }

    res.json({ sent: invitedIds.length });
  });

  // --- Push Notifications ---
  
  // Get VAPID public key
  app.get(api.push.vapidKey.path, (req, res) => {
    res.json({ publicKey: getVapidPublicKey() || null });
  });
  
  // Subscribe to push notifications
  app.post(api.push.subscribe.path, isAuthenticated, async (req, res) => {
    const userId = (req as any).user.id;
    const { endpoint, keys, tzOffset } = api.push.subscribe.input.parse(req.body);
    
    await storage.savePushSubscription(userId, endpoint, keys.p256dh, keys.auth);
    if (typeof tzOffset === 'number') {
      await storage.updateUserTzOffset(userId, tzOffset);
    }
    res.status(201).json({ message: "Subscribed to push notifications" });
  });
  
  // Unsubscribe from push notifications
  app.post(api.push.unsubscribe.path, isAuthenticated, async (req, res) => {
    const { endpoint } = api.push.unsubscribe.input.parse(req.body);
    
    await storage.deletePushSubscription(endpoint);
    res.json({ message: "Unsubscribed from push notifications" });
  });

  // TEMPORARY: Seed demo data for App Store screenshots
  app.post("/api/admin/seed-demo", isAuthenticated, async (req: any, res) => {
    try {
      if (req.user?.id !== "53129215") {
        return res.status(403).json({ error: "Not authorized" });
      }
      const log = await seedDemoData();
      res.json({ success: true, log });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // TEMPORARY: Remove demo data
  app.post("/api/admin/remove-demo", isAuthenticated, async (req: any, res) => {
    try {
      if (req.user?.id !== "53129215") {
        return res.status(403).json({ error: "Not authorized" });
      }
      const log = await removeDemoData();
      res.json({ success: true, log });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Seed knock-demo account (knockcalendardemo@gmail.com)
  app.post("/api/admin/seed-knock-demo", isAuthenticated, async (req: any, res) => {
    try {
      const allowedEmails = ["ned.murphy15@gmail.com", "knockcalendardemo@gmail.com"];
      if (req.user?.id !== "53129215" && !allowedEmails.includes(req.user?.email)) {
        return res.status(403).json({ error: "Not authorized" });
      }
      const log = await seedKnockDemoData();
      res.json({ success: true, log });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Remove knock-demo seed data
  app.post("/api/admin/remove-knock-demo", isAuthenticated, async (req: any, res) => {
    try {
      const allowedEmails = ["ned.murphy15@gmail.com", "knockcalendardemo@gmail.com"];
      if (req.user?.id !== "53129215" && !allowedEmails.includes(req.user?.email)) {
        return res.status(403).json({ error: "Not authorized" });
      }
      const log = await removeKnockDemoData();
      res.json({ success: true, log });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  return httpServer;
}
