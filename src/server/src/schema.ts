import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  goal: text("goal", { enum: ["daily", "cet4", "cet6", "ielts", "toeic"] })
    .notNull()
    .default("daily"),
  dailyNew: integer("daily_new").notNull().default(10),
  onboarded: integer("onboarded").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const wordProgress = sqliteTable("word_progress", {
  wordId: text("word_id").primaryKey(),
  deck: text("deck").notNull(),
  status: text("status", { enum: ["learning", "review", "mastered"] })
    .notNull()
    .default("learning"),
  ease: real("ease").notNull().default(2.5),
  intervalDays: integer("interval_days").notNull().default(0),
  repetitions: integer("repetitions").notNull().default(0),
  dueDate: text("due_date").notNull(),
  lapses: integer("lapses").notNull().default(0),
  lastGrade: text("last_grade"),
  isExample: integer("is_example").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const mistakes = sqliteTable("mistakes", {
  wordId: text("word_id").primaryKey(),
  deck: text("deck").notNull(),
  wrongCount: integer("wrong_count").notNull().default(1),
  resolved: integer("resolved").notNull().default(0),
  lastWrongAt: integer("last_wrong_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  isExample: integer("is_example").notNull().default(0),
});

export const studyDays = sqliteTable("study_days", {
  date: text("date").primaryKey(),
  newCount: integer("new_count").notNull().default(0),
  reviewCount: integer("review_count").notNull().default(0),
  quizCount: integer("quiz_count").notNull().default(0),
  quizCorrect: integer("quiz_correct").notNull().default(0),
  checkedIn: integer("checked_in").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
});

export const quizAttempts = sqliteTable("quiz_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  deck: text("deck").notNull(),
  total: integer("total").notNull(),
  correct: integer("correct").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  isExample: integer("is_example").notNull().default(0),
});
