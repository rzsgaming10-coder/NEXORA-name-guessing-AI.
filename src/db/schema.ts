import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(), // Firebase Auth UID
  email: text("email").notNull(),
  displayName: text("display_name"),
  photoUrl: text("photo_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const names = pgTable("names", {
  id: serial("id").primaryKey(),
  nameKey: text("name_key").notNull().unique(), // `${cleanEng}|${gender}`
  name: text("name").notNull(),
  bangla: text("bangla").notNull(),
  gender: text("gender").notNull(), // 'm' | 'f' | 'u'
  origin: text("origin").notNull(), // 'muslim' | 'hindu' | 'bangla' | 'modern' | 'indigenous'
  pop: integer("pop").notNull().default(2), // 1 | 2 | 3
  era: text("era").notNull().default("b"), // 'c' | 'm' | 'b'
  themes: text("themes").notNull().default("P"),
  nick: boolean("nick").notNull().default(false),
  formal: boolean("formal").notNull().default(false),
  isCustom: boolean("is_custom").notNull().default(false),
  createdByUserId: integer("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const gameRecords = pgTable("game_records", {
  id: serial("id").primaryKey(),
  clientId: text("client_id").notNull().unique(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  language: text("language").notNull(),
  outcome: text("outcome").notNull(), // 'nexora_won' | 'user_won' | 'time_up'
  actualName: text("actual_name"),
  questionsAsked: integer("questions_asked").notNull(),
  elapsedSeconds: integer("elapsed_seconds").notNull(),
  playedAt: timestamp("played_at").defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  names: many(names),
  gameRecords: many(gameRecords),
}));

export const namesRelations = relations(names, ({ one }) => ({
  creator: one(users, {
    fields: [names.createdByUserId],
    references: [users.id],
  }),
}));

export const gameRecordsRelations = relations(gameRecords, ({ one }) => ({
  player: one(users, {
    fields: [gameRecords.userId],
    references: [users.id],
  }),
}));
