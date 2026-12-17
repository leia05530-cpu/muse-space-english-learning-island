import { defineAction, z, type ActionsModule, type SpaceDb } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { DECKS, WORDS, WORD_MAP, wordsOfDeck, type DeckId, type Word } from "./vocab";

const deckEnum = z.enum(["daily", "cet4", "cet6", "ielts", "toeic"]);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const wordOut = z.object({
id: z.string(),
deck: z.string(),
deckLabel: z.string(),
word: z.string(),
phonetic: z.string(),
pos: z.string(),
meaning: z.string(),
example: z.string(),
exampleZh: z.string(),
});

function deckLabel(deck: string): string {
return DECKS.find((d) => d.id === deck)?.label?? deck;
}

function out(w: Word) {
return {...w, deckLabel: deckLabel(w.deck)};
}

function addDays(date: string, n: number): string {
const d = new Date(`${date}T00:00:00Z`);
d.setUTCDate(d.getUTCDate() + n);
return d.toISOString().slice(0, 10);
}

function shuffle<T>(arr: T[]): T[] {
const a = [...arr];
for (let i = a.length - 1; i > 0; i--) {
const j = Math.floor(Math.random() * (i + 1));
const t = a[i] as T;
a[i] = a[j] as T;
a[j] = t;
}
return a;
}

type Db = SpaceDb<typeof schema>;

async function bumpDay(
db: Db,
date: string,
patch: Partial<{ newCount: number; reviewCount: number; quizCount: number; quizCorrect: number; checkedIn: number}>,
) {
const [row] = await db.select().from(schema.studyDays).where(eq(schema.studyDays.date, date));
if (!row) {
await db.insert(schema.studyDays).values({
date,
newCount: patch.newCount?? 0,
reviewCount: patch.reviewCount?? 0,
quizCount: patch.quizCount?? 0,
quizCorrect: patch.quizCorrect?? 0,
checkedIn: patch.checkedIn?? 0,
});
return;
}
await db
.update(schema.studyDays)
.set({
newCount: row.newCount + (patch.newCount?? 0),
reviewCount: row.reviewCount + (patch.reviewCount?? 0),
quizCount: row.quizCount + (patch.quizCount?? 0),
quizCorrect: row.quizCorrect + (patch.quizCorrect?? 0),
checkedIn: patch.checkedIn? 1: row.checkedIn,
isExample: 0,
})
.where(eq(schema.studyDays.date, date));
}

async function upsertMistake(db: Db, word: Word) {
const [row] = await db.select().from(schema.mistakes).where(eq(schema.mistakes.wordId, word.id));
if (row) {
await db
.update(schema.mistakes)
.set({ wrongCount: row.wrongCount + 1, resolved: 0, lastWrongAt: new Date(), isExample: 0})
.where(eq(schema.mistakes.wordId, word.id));
} else {
await db.insert(schema.mistakes).values({ wordId: word.id, deck: word.deck, wrongCount: 1});
}
}

/** 错题回流：把词拉回今日复习队列。 */
async function reflux(db: Db, word: Word, today: string) {
const [row] = await db.select().from(schema.wordProgress).where(eq(schema.wordProgress.wordId, word.id));
if (row) {
await db
.update(schema.wordProgress)
.set({ dueDate: today, status: "learning", isExample: 0, updatedAt: new Date()})
.where(eq(schema.wordProgress.wordId, word.id));
} else {
await db.insert(schema.wordProgress).values({
wordId: word.id,
deck: word.deck,
status: "learning",
ease: 2.3,
intervalDays: 0,
repetitions: 0,
dueDate: today,
lapses: 1,
});
}
}

export const Actions = {
getState: defineAction({
description: "读取学习档案、今日任务、连续打卡、近 14 天进度与各词库掌握情况。",
request: z.object({ today: dateStr}),
response: z.object({
profile: z.object({ goal: deckEnum, dailyNew: z.number(), onboarded: z.boolean()}).nullable(),
streak: z.number(),
checkedInToday: z.boolean(),
dueCount: z.number(),
mistakeCount: z.number(),
learnedTotal: z.number(),
masteredTotal: z.number(),
todayNew: z.number(),
todayReview: z.number(),
todayQuiz: z.number(),
hasExamples: z.boolean(),
last14: z.array(
z.object({ date: z.string(), total: z.number(), newCount: z.number(), reviewCount: z.number(), quizCount: z.number()}),
),
decks: z.array(
z.object({
id: deckEnum,
label: z.string(),
sub: z.string(),
total: z.number(),
learned: z.number(),
mastered: z.number(),
due: z.number(),
}),
),
recentQuiz: z.array(z.object({ deck: z.string(), deckLabel: z.string(), total: z.number(), correct: z.number(), at: z.string()})),
}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
const progress = await db.select().from(schema.wordProgress);
const mistakeRows = await db.select().from(schema.mistakes);
const days = await db.select().from(schema.studyDays).orderBy(asc(schema.studyDays.date));
const attempts = await db
.select()
.from(schema.quizAttempts)
.orderBy(desc(schema.quizAttempts.id))
.limit(5);

const active = new Set(
days
.filter((d) => d.checkedIn === 1 || d.newCount + d.reviewCount + d.quizCount > 0)
.map((d) => d.date),
);
let streak = 0;
let cursor = active.has(args.today)? args.today: addDays(args.today, -1);
while (active.has(cursor)) {
streak += 1;
cursor = addDays(cursor, -1);
}

const todayRow = days.find((d) => d.date === args.today);
const last14 = Array.from({ length: 14}, (_, i) => {
const date = addDays(args.today, i - 13);
const row = days.find((d) => d.date === date);
const newCount = row?.newCount?? 0;
const reviewCount = row?.reviewCount?? 0;
const quizCount = row?.quizCount?? 0;
return { date, total: newCount + reviewCount + quizCount, newCount, reviewCount, quizCount};
});

return {
profile: prof
? { goal: prof.goal, dailyNew: prof.dailyNew, onboarded: prof.onboarded === 1}
: null,
streak,
checkedInToday: (todayRow?.checkedIn?? 0) === 1,
dueCount: progress.filter((p) => p.dueDate <= args.today).length,
mistakeCount: mistakeRows.filter((m) => m.resolved === 0).length,
learnedTotal: progress.length,
masteredTotal: progress.filter((p) => p.status === "mastered").length,
todayNew: todayRow?.newCount?? 0,
todayReview: todayRow?.reviewCount?? 0,
todayQuiz: todayRow?.quizCount?? 0,
hasExamples:
progress.some((p) => p.isExample === 1) ||
mistakeRows.some((m) => m.isExample === 1) ||
days.some((d) => d.isExample === 1),
last14,
decks: DECKS.map((d) => {
const rows = progress.filter((p) => p.deck === d.id);
return {
id: d.id,
label: d.label,
sub: d.sub,
total: wordsOfDeck(d.id).length,
learned: rows.length,
mastered: rows.filter((p) => p.status === "mastered").length,
due: rows.filter((p) => p.dueDate <= args.today).length,
};
}),
recentQuiz: attempts.map((a) => ({
deck: a.deck,
deckLabel: a.deck === "mistakes"? "错题测验": a.deck === "all"? "混合测验": deckLabel(a.deck),
total: a.total,
correct: a.correct,
at: a.createdAt.toISOString(),
})),
};
},
}),

saveProfile: defineAction({
description: "保存学习目标（日常/四级/六级/雅思/TOEIC）与每日新词量，首次引导与设置共用。",
request: z.object({ goal: deckEnum, dailyNew: z.number().int().min(3).max(30)}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
if (prof) {
await db
.update(schema.profile)
.set({ goal: args.goal, dailyNew: args.dailyNew, onboarded: 1, updatedAt: new Date()})
.where(eq(schema.profile.id, 1));
} else {
await db.insert(schema.profile).values({ id: 1, goal: args.goal, dailyNew: args.dailyNew, onboarded: 1});
}
ctx.invalidateQueries();
return { ok: true};
},
}),

getQueue: defineAction({
description: "取今日闪卡队列：到期复习词在前，目标词库的新词在后。",
request: z.object({ today: dateStr, deck: deckEnum.optional()}),
response: z.object({
reviews: z.array(wordOut),
fresh: z.array(wordOut),
deckLabel: z.string(),
}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
const goal: DeckId = args.deck?? prof?.goal?? "daily";
const dailyNew = prof?.dailyNew?? 10;
const progress = await db.select().from(schema.wordProgress).orderBy(asc(schema.wordProgress.dueDate));
const learnedIds = new Set(progress.map((p) => p.wordId));
const reviews = progress
.filter((p) => p.dueDate <= args.today)
.map((p) => WORD_MAP.get(p.wordId))
.filter((w): w is Word => Boolean(w))
.slice(0, 40)
.map(out);
const fresh = wordsOfDeck(goal)
.filter((w) =>!learnedIds.has(w.id))
.slice(0, dailyNew)
.map(out);
return { reviews, fresh, deckLabel: deckLabel(goal)};
},
}),

gradeWord: defineAction({
description: "给闪卡打分（忘了/模糊/记得/简单），按间隔重复算法排下次复习，忘了的进错题本。",
request: z.object({
wordId: z.string().min(1),
grade: z.enum(["again", "hard", "good", "easy"]),
today: dateStr,
}),
response: z.object({ ok: z.boolean(), nextDue: z.string(), intervalDays: z.number(), status: z.string()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const word = WORD_MAP.get(args.wordId);
if (!word) throw new Error("这个词不在词库里。");
const [row] = await db.select().from(schema.wordProgress).where(eq(schema.wordProgress.wordId, args.wordId));
const isNew =!row;
let ease = row?.ease?? 2.5;
let interval = row?.intervalDays?? 0;
let reps = row?.repetitions?? 0;
let lapses = row?.lapses?? 0;

if (args.grade === "again") {
ease = Math.max(1.3, ease - 0.2);
interval = 0;
reps = 0;
lapses += 1;
} else if (args.grade === "hard") {
ease = Math.max(1.3, ease - 0.15);
interval = reps === 0? 1: Math.max(1, Math.round(interval * 1.2));
reps += 1;
} else if (args.grade === "good") {
interval = reps === 0? 1: reps === 1? 3: Math.max(2, Math.round(interval * ease));
reps += 1;
} else {
ease = Math.min(2.9, ease + 0.15);
interval = reps === 0? 4: Math.max(3, Math.round(interval * ease * 1.3));
reps += 1;
}
const status = interval >= 21? "mastered": reps >= 2? "review": "learning";
const dueDate = addDays(args.today, interval);
const values = {
wordId: word.id,
deck: word.deck,
status: status as "learning" | "review" | "mastered",
ease,
intervalDays: interval,
repetitions: reps,
dueDate,
lapses,
lastGrade: args.grade,
isExample: 0,
updatedAt: new Date(),
};
if (row) {
await db.update(schema.wordProgress).set(values).where(eq(schema.wordProgress.wordId, word.id));
} else {
await db.insert(schema.wordProgress).values(values);
}
if (args.grade === "again") {
await upsertMistake(db, word);
} else if (args.grade === "good" || args.grade === "easy") {
const [m] = await db.select().from(schema.mistakes).where(eq(schema.mistakes.wordId, word.id));
if (m && m.resolved === 0 && interval >= 3) {
await db.update(schema.mistakes).set({ resolved: 1}).where(eq(schema.mistakes.wordId, word.id));
}
}
await bumpDay(db, args.today, isNew? { newCount: 1}: { reviewCount: 1});
ctx.invalidateQueries();
return { ok: true, nextDue: dueDate, intervalDays: interval, status};
},
}),

getQuiz: defineAction({
description: "生成一轮四选一测验：优先抽错题与到期词，不足时从词库补。",
request: z.object({
today: dateStr,
scope: z.enum(["goal", "mistakes", "all"]).default("goal"),
deck: deckEnum.optional(),
count: z.number().int().min(5).max(20).default(10),
}),
response: z.object({
questions: z.array(
z.object({
wordId: z.string(),
word: z.string(),
phonetic: z.string(),
pos: z.string(),
deckLabel: z.string(),
options: z.array(z.string()),
correct: z.string(),
example: z.string(),
}),
),
}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
const goal: DeckId = args.deck?? prof?.goal?? "daily";
const progress = await db.select().from(schema.wordProgress);
const mistakeRows = await db.select().from(schema.mistakes);
const unresolved = new Set(mistakeRows.filter((m) => m.resolved === 0).map((m) => m.wordId));
const dueIds = new Set(progress.filter((p) => p.dueDate <= args.today).map((p) => p.wordId));
const learnedIds = new Set(progress.map((p) => p.wordId));

let pool: Word[];
if (args.scope === "mistakes") {
pool = WORDS.filter((w) => unresolved.has(w.id));
if (pool.length < args.count) {
pool = [...pool,...shuffle(WORDS.filter((w) => dueIds.has(w.id) &&!unresolved.has(w.id)))];
}
} else if (args.scope === "all") {
pool = shuffle(WORDS);
} else {
const deckWords = wordsOfDeck(goal);
const priority = deckWords.filter((w) => unresolved.has(w.id) || dueIds.has(w.id));
const learned = deckWords.filter((w) => learnedIds.has(w.id) &&!priority.includes(w));
const rest = deckWords.filter((w) =>!learnedIds.has(w.id));
pool = [...shuffle(priority),...shuffle(learned),...shuffle(rest)];
}
const picked = pool.slice(0, args.count);
const questions = picked.map((w) => {
const distractors = shuffle(wordsOfDeck(w.deck).filter((x) => x.id!== w.id && x.meaning!== w.meaning))
.slice(0, 3)
.map((x) => x.meaning);
return {
wordId: w.id,
word: w.word,
phonetic: w.phonetic,
pos: w.pos,
deckLabel: deckLabel(w.deck),
options: shuffle([w.meaning,...distractors]),
correct: w.meaning,
example: w.example,
};
});
return { questions};
},
}),

submitQuiz: defineAction({
description: "提交测验答案并评分；答错的词进错题本并回流到今日复习队列。",
request: z.object({
today: dateStr,
scope: z.enum(["goal", "mistakes", "all"]).default("goal"),
deck: deckEnum.optional(),
answers: z.array(z.object({ wordId: z.string(), chosen: z.string()})).min(1).max(20),
}),
response: z.object({
total: z.number(),
correct: z.number(),
results: z.array(
z.object({ wordId: z.string(), word: z.string(), correct: z.boolean(), rightMeaning: z.string(), chosen: z.string()}),
),
}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
const results: { wordId: string; word: string; correct: boolean; rightMeaning: string; chosen: string}[] = [];
let correct = 0;
for (const a of args.answers) {
const word = WORD_MAP.get(a.wordId);
if (!word) continue;
const ok = a.chosen === word.meaning;
if (ok) {
correct += 1;
const [m] = await db.select().from(schema.mistakes).where(eq(schema.mistakes.wordId, word.id));
if (m && m.resolved === 0) {
const left = m.wrongCount - 1;
await db
.update(schema.mistakes)
.set({ wrongCount: Math.max(0, left), resolved: left <= 0? 1: 0, isExample: 0})
.where(eq(schema.mistakes.wordId, word.id));
}
} else {
await upsertMistake(db, word);
await reflux(db, word, args.today);
}
results.push({ wordId: word.id, word: word.word, correct: ok, rightMeaning: word.meaning, chosen: a.chosen});
}
const deckLabelForAttempt =
args.scope === "mistakes"? "mistakes": args.scope === "all"? "all": (args.deck?? prof?.goal?? "daily");
await db.insert(schema.quizAttempts).values({ deck: deckLabelForAttempt, total: results.length, correct});
await bumpDay(db, args.today, { quizCount: results.length, quizCorrect: correct});
ctx.invalidateQueries();
return { total: results.length, correct, results};
},
}),

listMistakes: defineAction({
description: "列出错题本：未攻克的词按错误次数排序，含已攻克记录。",
request: z.object({}),
response: z.object({
open: z.array(wordOut.extend({ wrongCount: z.number(), isExample: z.boolean(), dueDate: z.string().nullable()})),
resolved: z.array(wordOut.extend({ wrongCount: z.number(), isExample: z.boolean(), dueDate: z.string().nullable()})),
}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
const rows = await db.select().from(schema.mistakes).orderBy(desc(schema.mistakes.wrongCount));
const progress = await db.select().from(schema.wordProgress);
const dueMap = new Map(progress.map((p) => [p.wordId, p.dueDate]));
const map = (r: (typeof rows)[number]) => {
const w = WORD_MAP.get(r.wordId);
return w
? {...out(w), wrongCount: r.wrongCount, isExample: r.isExample === 1, dueDate: dueMap.get(r.wordId)?? null}
: null;
};
return {
open: rows.filter((r) => r.resolved === 0).map(map).filter((x) => x!== null),
resolved: rows.filter((r) => r.resolved === 1).map(map).filter((x) => x!== null),
};
},
}),

resolveMistake: defineAction({
description: "把一个错题标记为已攻克，或重新放回错题本。",
request: z.object({ wordId: z.string().min(1), resolved: z.boolean()}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
await db
.update(schema.mistakes)
.set({ resolved: args.resolved? 1: 0, isExample: 0})
.where(eq(schema.mistakes.wordId, args.wordId));
ctx.invalidateQueries();
return { ok: true};
},
}),

listWords: defineAction({
description: "浏览分级词库，可按词库、关键词与掌握状态筛选。",
request: z.object({
deck: z.union([deckEnum, z.literal("all")]).default("all"),
query: z.string().max(60).default(""),
filter: z.enum(["all", "unlearned", "learning", "mastered"]).default("all"),
}),
response: z.object({
words: z.array(
wordOut.extend({
status: z.string(),
dueDate: z.string().nullable(),
intervalDays: z.number(),
isExample: z.boolean(),
}),
),
}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const progress = await db.select().from(schema.wordProgress);
const pmap = new Map(progress.map((p) => [p.wordId, p]));
const q = args.query.trim().toLowerCase();
const words = WORDS.filter((w) => args.deck === "all" || w.deck === args.deck)
.filter((w) =>!q || w.word.toLowerCase().includes(q) || w.meaning.includes(q))
.map((w) => {
const p = pmap.get(w.id);
return {
...out(w),
status: p? p.status: "unlearned",
dueDate: p?.dueDate?? null,
intervalDays: p?.intervalDays?? 0,
isExample: (p?.isExample?? 0) === 1,
};
})
.filter((w) => {
if (args.filter === "all") return true;
if (args.filter === "unlearned") return w.status === "unlearned";
if (args.filter === "mastered") return w.status === "mastered";
return w.status === "learning" || w.status === "review";
});
return { words};
},
}),

setWordStatus: defineAction({
description: "在词库里手动标记一个词：已掌握、加入今日复习，或重置为未学。",
request: z.object({
wordId: z.string().min(1),
action: z.enum(["mastered", "reviewToday", "reset"]),
today: dateStr,
}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const word = WORD_MAP.get(args.wordId);
if (!word) throw new Error("这个词不在词库里。");
if (args.action === "reset") {
await db.delete(schema.wordProgress).where(eq(schema.wordProgress.wordId, word.id));
} else {
const values =
args.action === "mastered"
? { status: "mastered" as const, intervalDays: 30, repetitions: 5, dueDate: addDays(args.today, 30)}
: { status: "learning" as const, intervalDays: 0, repetitions: 0, dueDate: args.today};
const [row] = await db.select().from(schema.wordProgress).where(eq(schema.wordProgress.wordId, word.id));
if (row) {
await db
.update(schema.wordProgress)
.set({...values, isExample: 0, updatedAt: new Date()})
.where(eq(schema.wordProgress.wordId, word.id));
} else {
await db.insert(schema.wordProgress).values({ wordId: word.id, deck: word.deck, ease: 2.5, lapses: 0,...values});
}
}
ctx.invalidateQueries();
return { ok: true};
},
}),

checkIn: defineAction({
description: "今日打卡，计入连续学习天数。",
request: z.object({ today: dateStr}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
await bumpDay(db, args.today, { checkedIn: 1});
ctx.invalidateQueries();
return { ok: true};
},
}),

loadExamples: defineAction({
description: "载入标注为的学习记录，方便先看懂用法，可一键清空。",
request: z.object({ today: dateStr, goal: deckEnum.default("cet4")}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
if (!prof) {
await db.insert(schema.profile).values({ id: 1, goal: args.goal, dailyNew: 10, onboarded: 1});
}
const goal: DeckId = prof?.goal?? args.goal;
const deckWords = wordsOfDeck(goal);
const progress = await db.select().from(schema.wordProgress);
const have = new Set(progress.map((p) => p.wordId));
const picks = deckWords.filter((w) =>!have.has(w.id)).slice(0, 14);
const plans: { status: "learning" | "review" | "mastered"; interval: number; reps: number; dueOffset: number}[] = [
{ status: "learning", interval: 0, reps: 0, dueOffset: 0},
{ status: "learning", interval: 1, reps: 1, dueOffset: 0},
{ status: "review", interval: 3, reps: 2, dueOffset: 0},
{ status: "review", interval: 6, reps: 3, dueOffset: 1},
{ status: "review", interval: 8, reps: 3, dueOffset: 2},
{ status: "mastered", interval: 30, reps: 5, dueOffset: 12},
{ status: "mastered", interval: 24, reps: 5, dueOffset: 9},
{ status: "learning", interval: 1, reps: 1, dueOffset: 0},
{ status: "review", interval: 4, reps: 2, dueOffset: 3},
{ status: "learning", interval: 0, reps: 0, dueOffset: 0},
{ status: "review", interval: 10, reps: 4, dueOffset: 5},
{ status: "mastered", interval: 45, reps: 6, dueOffset: 20},
{ status: "learning", interval: 2, reps: 1, dueOffset: 1},
{ status: "review", interval: 7, reps: 3, dueOffset: 4},
];
for (let i = 0; i < picks.length; i++) {
const w = picks[i] as Word;
const plan = plans[i % plans.length] as (typeof plans)[number];
await db.insert(schema.wordProgress).values({
wordId: w.id,
deck: w.deck,
status: plan.status,
ease: 2.5,
intervalDays: plan.interval,
repetitions: plan.reps,
dueDate: addDays(args.today, plan.dueOffset),
lapses: i % 4 === 0? 1: 0,
lastGrade: "good",
isExample: 1,
});
}
const mistakePicks = picks.slice(0, 4);
for (let i = 0; i < mistakePicks.length; i++) {
const w = mistakePicks[i] as Word;
const [m] = await db.select().from(schema.mistakes).where(eq(schema.mistakes.wordId, w.id));
if (!m) {
await db.insert(schema.mistakes).values({
wordId: w.id,
deck: w.deck,
wrongCount: 3 - i,
resolved: i === 3? 1: 0,
isExample: 1,
});
}
}
const dayPlans = [
{ offset: -6, newCount: 8, reviewCount: 4, quizCount: 0, quizCorrect: 0},
{ offset: -5, newCount: 10, reviewCount: 6, quizCount: 10, quizCorrect: 7},
{ offset: -4, newCount: 6, reviewCount: 9, quizCount: 0, quizCorrect: 0},
{ offset: -3, newCount: 10, reviewCount: 8, quizCount: 10, quizCorrect: 8},
{ offset: -2, newCount: 5, reviewCount: 12, quizCount: 0, quizCorrect: 0},
{ offset: -1, newCount: 10, reviewCount: 7, quizCount: 10, quizCorrect: 9},
];
for (const d of dayPlans) {
const date = addDays(args.today, d.offset);
const [row] = await db.select().from(schema.studyDays).where(eq(schema.studyDays.date, date));
if (!row) {
await db.insert(schema.studyDays).values({
date,
newCount: d.newCount,
reviewCount: d.reviewCount,
quizCount: d.quizCount,
quizCorrect: d.quizCorrect,
checkedIn: 1,
isExample: 1,
});
}
}
await db.insert(schema.quizAttempts).values([
{ deck: goal, total: 10, correct: 8, isExample: 1},
{ deck: goal, total: 10, correct: 9, isExample: 1},
]);
ctx.invalidateQueries();
return { ok: true};
},
}),

clearExamples: defineAction({
description: "一键清空所有记录，不影响自己的学习数据。",
request: z.object({}),
response: z.object({ ok: z.boolean()}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
await db.delete(schema.wordProgress).where(eq(schema.wordProgress.isExample, 1));
await db.delete(schema.mistakes).where(eq(schema.mistakes.isExample, 1));
await db.delete(schema.studyDays).where(eq(schema.studyDays.isExample, 1));
await db.delete(schema.quizAttempts).where(eq(schema.quizAttempts.isExample, 1));
ctx.invalidateQueries();
return { ok: true};
},
}),

resetAll: defineAction({
description: "清空全部学习记录（进度、错题、打卡、测验），保留学习目标设置。",
request: z.object({}),
response: z.object({ ok: z.boolean()}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
await db.delete(schema.wordProgress);
await db.delete(schema.mistakes);
await db.delete(schema.studyDays);
await db.delete(schema.quizAttempts);
ctx.invalidateQueries();
return { ok: true};
},
}),
} satisfies ActionsModule;
