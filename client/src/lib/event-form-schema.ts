import { z } from "zod";

export const sharingChoiceMessage =
  "Please choose Yes or No: can guests share this event on their Knock boards?";

export const eventFormSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional(),
  location: z.string().optional(),
  type: z.enum(["available", "unavailable", "event"]),
  openToJoin: z.boolean().default(true),
  allowGuestsToShare: z.boolean().nullable().default(null),
  allowAttendeeComments: z.boolean().default(true),
  notifyOnJoin: z.boolean().default(true),
  startTime: z.string(),
  endTime: z.string(),
  visibility: z.enum(["all_friends", "specific_group", "specific_friends", "only_me"]).default("all_friends"),
  visibleToGroupId: z.number().optional().nullable(),
  visibleToFriendIds: z.array(z.string()).optional().nullable(),
  requiresRsvp: z.boolean().default(false),
  recurrenceType: z.enum(["none", "daily", "weekly", "biweekly", "monthly", "custom"]).default("none"),
  recurrenceDays: z.array(z.string()).optional().nullable(),
  recurrenceEndDate: z.string().optional().nullable(),
}).refine(data => data.type !== "event" || !!data.title, {
  message: "Title is required",
  path: ["title"],
}).refine(data => data.type !== "event" || data.allowGuestsToShare !== null, {
  message: sharingChoiceMessage,
  path: ["allowGuestsToShare"],
});

export type EventFormValues = z.infer<typeof eventFormSchema>;