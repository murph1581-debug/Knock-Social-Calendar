import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { setupAuth, registerAuthRoutes, isAuthenticated } from "./replit_integrations/auth";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup Auth FIRST
  await setupAuth(app);
  registerAuthRoutes(app);
  
  // Register Object Storage routes for file uploads
  registerObjectStorageRoutes(app);

  // --- Friendships ---

  app.get(api.friends.list.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const friends = await storage.getFriendships(userId);
    const pending = await storage.getPendingFriendRequests(userId);
    res.json({ friends, pending });
  });

  app.get(api.friends.search.path, isAuthenticated, async (req, res) => {
    const query = req.query.query as string;
    // @ts-ignore
    const userId = req.user.claims.sub;
    if (!query || query.length < 2) return res.json([]);
    
    const users = await storage.searchUsers(query, userId);
    res.json(users);
  });

  app.post(api.friends.request.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const { receiverId } = api.friends.request.input.parse(req.body);
    
    if (receiverId === userId) {
      return res.status(400).json({ message: "Cannot add yourself" });
    }

    const friendship = await storage.createFriendRequest(userId, receiverId);
    res.status(201).json(friendship);
  });

  app.patch(api.friends.respond.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const { status } = api.friends.respond.input.parse(req.body);
    
    const updated = await storage.updateFriendshipStatus(Number(id), status);
    if (!updated && status === 'accepted') {
       return res.status(404).json({ message: "Friendship request not found" });
    }
    
    res.json(updated || { message: "Deleted" });
  });

  app.delete(api.friends.delete.path, isAuthenticated, async (req, res) => {
    const { id } = req.params;
    await storage.deleteFriendship(Number(id));
    res.status(204).end();
  });

  // --- Groups ---

  app.get(api.groups.list.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const groups = await storage.getGroups(userId);
    res.json(groups);
  });

  app.post(api.groups.create.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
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
    // @ts-ignore
    const currentUserId = req.user.claims.sub;
    const targetUserId = req.query.userId as string || currentUserId;
    
    const entries = await storage.getCalendarEntries(targetUserId, currentUserId);
    
    const hydratedEntries = entries.map(entry => ({
      ...entry,
      isAttendee: entry.attendees?.some(a => a.userId === currentUserId)
    }));

    res.json(hydratedEntries);
  });

  app.post(api.calendar.create.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const body = api.calendar.create.input.parse(req.body);
    
    const entry = await storage.createCalendarEntry({
      ...body,
      userId,
      startTime: new Date(body.startTime),
      endTime: new Date(body.endTime),
      recurrenceEndDate: body.recurrenceEndDate ? new Date(body.recurrenceEndDate) : null
    });
    
    res.status(201).json(entry);
  });

  app.put(api.calendar.update.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const { id } = req.params;
    
    const existing = await storage.getCalendarEntry(Number(id));
    if (!existing || existing.userId !== userId) {
      return res.status(404).json({ message: "Entry not found or unauthorized" });
    }

    const body = api.calendar.update.input.parse(req.body);
    const updates: any = { ...body };
    if (body.startTime) updates.startTime = new Date(body.startTime);
    if (body.endTime) updates.endTime = new Date(body.endTime);
    if (body.recurrenceEndDate) updates.recurrenceEndDate = new Date(body.recurrenceEndDate);

    const updated = await storage.updateCalendarEntry(Number(id), updates);
    res.json(updated);
  });

  app.delete(api.calendar.delete.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const { id } = req.params;
    
    const existing = await storage.getCalendarEntry(Number(id));
    if (!existing || existing.userId !== userId) {
      return res.status(404).json({ message: "Entry not found or unauthorized" });
    }

    await storage.deleteCalendarEntry(Number(id));
    res.status(204).end();
  });

  app.post(api.calendar.join.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const { id } = req.params;
    const { status } = api.calendar.join.input.parse(req.body);
    
    const entry = await storage.getCalendarEntry(Number(id));
    if (!entry) return res.status(404).json({ message: "Entry not found" });

    if (!entry.openToJoin) {
      return res.status(400).json({ message: "This event is not open to join" });
    }

    const attendee = await storage.joinEvent(Number(id), userId, status);
    res.json(attendee);
  });

  app.post(api.calendar.leave.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const { id } = req.params;
    
    await storage.leaveEvent(Number(id), userId);
    res.json({ message: "Left event" });
  });

  app.post(api.calendar.invite.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const { id } = req.params;
    const { friendId } = api.calendar.invite.input.parse(req.body);
    
    const entry = await storage.getCalendarEntry(Number(id));
    if (!entry) return res.status(404).json({ message: "Entry not found" });
    if (entry.userId !== userId) {
      return res.status(403).json({ message: "Only the host can invite friends" });
    }

    const attendee = await storage.inviteToEvent(Number(id), friendId);
    res.json(attendee);
  });

  // --- Profile ---
  
  app.patch(api.profile.update.path, isAuthenticated, async (req, res) => {
    // @ts-ignore
    const userId = req.user.claims.sub;
    const updates = api.profile.update.input.parse(req.body);
    
    const updated = await storage.updateUserProfile(userId, updates);
    if (!updated) {
      return res.status(400).json({ message: "Failed to update profile" });
    }
    res.json(updated);
  });

  return httpServer;
}
