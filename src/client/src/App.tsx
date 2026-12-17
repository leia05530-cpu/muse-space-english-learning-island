import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type WordItem = ApiResponse<typeof api, "getQueue">["reviews"][number];
type DeckId = "daily" | "cet4" | "cet6" | "ielts" | "toeic";
type Tab = "home" | "cards" | "quiz" | "mistakes" | "library";
type QuizScope = "goal" | "mistakes" | "all";

const DECK_OPTIONS: { id: DeckId; label: string; sub: string}[] = [
{ id: "daily", label: "日常口语", sub: "生活旅行高频词"},
{ id: "cet4", label: "四级 CET-4", sub: "大学英语四级核心"},
{ id: "cet6", label: "六级 CET-6", sub: "大学英语六级进阶"},
{ id: "ielts", label: "雅思 IELTS", sub: "学术与写作高频"},
{ id: "toeic", label: "TOEIC", sub: "职场商务英语"},
];

function todayStr(): string {
const d = new Date();
const m = `${d.getMonth() + 1}`.padStart(2, "0");
const day = `${d.getDate()}`.padStart(2, "0");
return `${d.getFullYear()}-${m}-${day}`;
}

function speak(word: string) {
try {
const synth = window.speechSynthesis;
if (!synth) return;
synth.cancel();
const u = new SpeechSynthesisUtterance(word);
u.lang = "en-US";
u.rate = 0.9;
synth.speak(u);
} catch {
/* 设备不支持朗读时静默 */
}
}

function Icon({ path}: { path: string}) {
return (
<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
<path d={path} />
</svg>
);
}

const ICONS = {
home: "M3 11.5 12 4l9 7.5M5.5 10v9h13v-9",
cards: "M8 3h11a2 2 0 0 1 2 2v11M5 7h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z",
quiz: "M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
mistakes: "M12 8v5M12 16.5v.5M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
library: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13ZM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
sound: "M11 5 6 9H3v6h3l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
flame: "M12 3c1 3-2 4.5-2 7a2 2 0 0 0 4 0c0-1-.5-1.8-1-2.5 2.5 1.2 4 3.4 4 6a5 5 0 0 1-10 0c0-4 3.5-6 5-10.5Z",
};

export function App() {
const today = useMemo(todayStr, []);
const queryClient = useQueryClient();
const [tab, setTab] = useState<Tab>("home");
const [quizScope, setQuizScope] = useState<QuizScope>("goal");
const [libraryDeck, setLibraryDeck] = useState<DeckId | "all">("all");
const [notice, setNotice] = useState("");

const state = useQuery({ queryKey: ["state", today], queryFn: () => api.getState({ today})});
const invalidate = () => queryClient.invalidateQueries();
const fail = (msg: string) => () => setNotice(msg);

const saveProfile = useMutation({
mutationFn: (v: { goal: DeckId; dailyNew: number}) => api.saveProfile(v),
onSuccess: () => {
setNotice("");
invalidate();
},
onError: fail("保存失败，请再试一次。"),
});
const loadExamples = useMutation({
mutationFn: (goal: DeckId) => api.loadExamples({ today, goal}),
onSuccess: invalidate,
onError: fail("载入示例失败，请再试一次。"),
});
const checkIn = useMutation({
mutationFn: () => api.checkIn({ today}),
onSuccess: invalidate,
onError: fail("打卡失败，请再试一次。"),
});

const data = state.data;
const goal: DeckId = data?.profile?.goal?? "daily";
const showOnboarding = Boolean(data) && (!data?.profile ||!data.profile.onboarded);

const tabs: { id: Tab; label: string; icon: string; badge?: number}[] = [
{ id: "home", label: "今日", icon: ICONS.home},
{ id: "cards", label: "闪卡", icon: ICONS.cards, badge: data?.dueCount},
{ id: "quiz", label: "测验", icon: ICONS.quiz},
{ id: "mistakes", label: "错题本", icon: ICONS.mistakes, badge: data?.mistakeCount},
{ id: "library", label: "词库", icon: ICONS.library},
];

return (
<div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
<SafeAreaTopScrim backgroundColor="var(--bg)" />
<div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 md:px-8">
<nav
aria-label="主导航"
className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-safe md:static md:order-first md:border-b md:border-t-0 md:bg-transparent md:pb-0 md:pt-safe"
>
<div className="mx-auto flex max-w-5xl items-stretch justify-around md:justify-start md:gap-2 md:py-3">
{tabs.map((t) => (
<button
key={t.id}
type="button"
aria-label={t.label}
aria-current={tab === t.id? "page": undefined}
onClick={() => setTab(t.id)}
className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-xs md:min-h-10 md:flex-none md:flex-row md:gap-2 md:rounded-full md:px-4 md:text-sm ${
tab === t.id
? "font-semibold text-[var(--accent)] md:bg-[var(--accent)] md:text-[var(--on-accent)]"
: "text-[var(--dim)]"
}`}
>
<Icon path={t.icon} />
<span>{t.label}</span>
{t.badge? (
<span className="absolute right-1/2 top-1 translate-x-6 rounded-full bg-[var(--coral)] px-1.5 text-[10px] font-bold leading-4 text-white md:static md:translate-x-0">
{t.badge}
</span>
): null}
</button>
))}
</div>
</nav>

<main className="flex-1 pb-28 pt-4 md:pb-12 md:pt-6">
{notice && (
<p role="status" className="mb-3 rounded-xl border border-[var(--coral)] bg-[var(--surface)] px-4 py-2 text-sm text-[var(--coral)]">
{notice}
</p>
)}
{state.isPending && <p className="py-16 text-center text-[var(--dim)]">正在登岛…</p>}
{state.error && (
<div className="py-16 text-center">
<p className="text-[var(--dim)]">加载失败，检查一下网络再试。</p>
<button type="button" onClick={() => state.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]">
重新加载
</button>
</div>
)}
{data && tab === "home" && (
<Home
data={data}
today={today}
onCards={() => setTab("cards")}
onQuiz={() => {
setQuizScope("goal");
setTab("quiz");
}}
onMistakes={() => setTab("mistakes")}
onLibrary={(deck) => {
setLibraryDeck(deck);
setTab("library");
}}
onCheckIn={() => checkIn.mutate()}
checkingIn={checkIn.isPending}
onSaveProfile={(g, n) => saveProfile.mutate({ goal: g, dailyNew: n})}
onLoadExamples={() => loadExamples.mutate(goal)}
setNotice={setNotice}
/>
)}
{data && tab === "cards" && <Cards today={today} goal={goal} onQuiz={() => setTab("quiz")} onHome={() => setTab("home")} setNotice={setNotice} />}
{data && tab === "quiz" && (
<Quiz today={today} goal={goal} scope={quizScope} setScope={setQuizScope} onCards={() => setTab("cards")} onMistakes={() => setTab("mistakes")} setNotice={setNotice} />
)}
{data && tab === "mistakes" && (
<Mistakes
onQuiz={() => {
setQuizScope("mistakes");
setTab("quiz");
}}
onCards={() => setTab("cards")}
setNotice={setNotice}
/>
)}
{data && tab === "library" && <Library today={today} deck={libraryDeck} setDeck={setLibraryDeck} setNotice={setNotice} />}
</main>
</div>

{showOnboarding && (
<Onboarding
saving={saveProfile.isPending || loadExamples.isPending}
onSave={(g, n) => saveProfile.mutate({ goal: g, dailyNew: n})}
onExamples={(g, n) => {
saveProfile.mutate(
{ goal: g, dailyNew: n},
{ onSuccess: () => loadExamples.mutate(g)},
);
}}
onSkip={() => saveProfile.mutate({ goal: "daily", dailyNew: 10})}
/>
)}
</div>
);
}

function Onboarding({
saving,
onSave,
onExamples,
onSkip,
}: {
saving: boolean;
onSave: (goal: DeckId, dailyNew: number) => void;
onExamples: (goal: DeckId, dailyNew: number) => void;
onSkip: () => void;
}) {
const [goal, setGoal] = useState<DeckId>("daily");
const [dailyNew, setDailyNew] = useState(10);
return (
<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="欢迎来到英语学习岛">
<div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-6 pb-24 sm:rounded-3xl sm:pb-6">
<p className="text-sm text-[var(--dim)]">欢迎来到</p>
<h1 className="font-display mt-1 text-3xl font-bold">英语学习岛</h1>
<p className="mt-2 text-sm leading-6 text-[var(--dim)]">
每天翻闪卡学新词、按间隔重复清复习、错题自动回流再考你一次。先选一个目标，之后随时能在「今日」页改。
</p>
<h2 className="mt-5 text-sm font-semibold">你的目标</h2>
<div className="mt-2 grid grid-cols-2 gap-2">
{DECK_OPTIONS.map((d) => (
<button
key={d.id}
type="button"
aria-label={`目标 ${d.label}`}
aria-pressed={goal === d.id}
onClick={() => setGoal(d.id)}
className={`rounded-2xl border px-3 py-3 text-left ${
goal === d.id? "border-[var(--accent)] bg-[var(--surface-alt)] ring-1 ring-[var(--accent)]": "border-[var(--border)]"
}`}
>
<span className="block font-semibold">{d.label}</span>
<span className="mt-0.5 block text-xs text-[var(--dim)]">{d.sub}</span>
</button>
))}
</div>
<h2 className="mt-5 text-sm font-semibold">每天学几个新词</h2>
<div className="mt-2 flex gap-2">
{[5, 10, 15, 20].map((n) => (
<button
key={n}
type="button"
aria-label={`每天 ${n} 个新词`}
aria-pressed={dailyNew === n}
onClick={() => setDailyNew(n)}
className={`flex-1 rounded-full border py-2 font-medium ${
dailyNew === n? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]": "border-[var(--border)] text-[var(--dim)]"
}`}
>
{n} 个
</button>
))}
</div>
<div className="mt-5 flex gap-2">
<button type="button" disabled={saving} onClick={() => onSave(goal, dailyNew)} className="flex-1 rounded-full bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-60">
保存并开始
</button>
<button type="button" disabled={saving} onClick={() => onExamples(goal, dailyNew)} className="flex-1 rounded-full border border-[var(--border)] px-4 py-2.5 font-medium disabled:opacity-60">
载入示例看看
</button>
<button type="button" disabled={saving} onClick={onSkip} className="rounded-full px-2 py-2.5 text-[var(--dim)] disabled:opacity-60">
跳过
</button>
</div>
<p className="mt-3 text-xs leading-5 text-[var(--dim)]">示例数据都标有「示例」徽标，看懂用法后可在「今日」页一键清空，不影响你自己的记录。</p>
</div>
</div>
);
}

function IslandHero({ data}: { data: State}) {
const goalLabel = DECK_OPTIONS.find((d) => d.id === data.profile?.goal)?.label?? "日常口语";
const dailyNew = data.profile?.dailyNew?? 10;
const newLeft = Math.max(0, dailyNew - data.todayNew);
return (
<section aria-label="今日航线" className="overflow-hidden rounded-3xl bg-[var(--accent)] text-[var(--on-accent)]">
<div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-5">
<div>
<p className="text-sm opacity-80">
{new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long"})} · 目标 {goalLabel}
</p>
<h1 className="font-display mt-1 text-2xl font-bold md:text-3xl">
{data.dueCount > 0? `先清 ${data.dueCount} 个到期复习，再学新词`: "复习已清零，今天只管向前航行"}
</h1>
</div>
<div className="flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5" aria-label={`连续学习 ${data.streak} 天`}>
<span className="text-[var(--gold)]">
<Icon path={ICONS.flame} />
</span>
<span className="font-bold">{data.streak} 天</span>
</div>
</div>
<svg viewBox="0 0 420 190" className="block w-full" role="img" aria-label={`岛屿航线：到期复习 ${data.dueCount} 个，今日新词还差 ${newLeft} 个，错题 ${data.mistakeCount} 个`}>
<ellipse cx="210" cy="118" rx="185" ry="58" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 6" />
<ellipse cx="210" cy="112" rx="140" ry="44" fill="none" stroke="currentColor" strokeOpacity="0.3" />
<path d="M70 128 Q120 78 205 84 Q300 76 352 122 Q300 158 205 156 Q112 158 70 128Z" fill="var(--sand)" fillOpacity="0.9" />
<path d="M120 122 Q165 92 215 96 Q275 92 312 120 Q262 142 212 140 Q158 142 120 122Z" fill="currentColor" fillOpacity="0.18" />
<path d="M96 132 Q170 66 238 92 Q300 112 338 96" fill="none" stroke="var(--coral)" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" />
<g fontSize="13" fontWeight="700" textAnchor="middle">
<circle cx="96" cy="132" r="17" fill="var(--coral)" />
<text x="96" y="137" fill="#fff">{data.dueCount}</text>
<circle cx="238" cy="92" r="17" fill="var(--accent)" stroke="#fff" strokeWidth="2" />
<text x="238" y="97" fill="var(--on-accent)">{newLeft}</text>
<circle cx="338" cy="96" r="17" fill="var(--gold)" />
<text x="338" y="101" fill="#12312e">{data.mistakeCount}</text>
</g>
<g fontSize="12" textAnchor="middle" fill="currentColor">
<text x="96" y="168">到期复习</text>
<text x="238" y="66">今日新词</text>
<text x="338" y="70">错题本</text>
</g>
</svg>
</section>
);
}

function ProgressBar({ label, value, target, color}: { label: string; value: number; target: number; color: string}) {
const pct = target > 0? Math.min(100, Math.round((value / target) * 100)): 0;
return (
<div>
<div className="flex items-baseline justify-between text-sm">
<span>{label}</span>
<span className="text-[var(--dim)]">
{value} / {target}
</span>
</div>
<div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemax={target}>
<div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color}} />
</div>
</div>
);
}

function Home(props: {
data: State;
today: string;
onCards: () => void;
onQuiz: () => void;
onMistakes: () => void;
onLibrary: (deck: DeckId | "all") => void;
onCheckIn: () => void;
checkingIn: boolean;
onSaveProfile: (goal: DeckId, dailyNew: number) => void;
onLoadExamples: () => void;
setNotice: (s: string) => void;
}) {
const { data} = props;
const queryClient = useQueryClient();
const [goal, setGoal] = useState<DeckId>(data.profile?.goal?? "daily");
const [dailyNew, setDailyNew] = useState(data.profile?.dailyNew?? 10);
const [confirmReset, setConfirmReset] = useState(false);
const maxDay = Math.max(10,...data.last14.map((d) => d.total));

const clearExamples = useMutation({
mutationFn: () => api.clearExamples({}),
onSuccess: () => queryClient.invalidateQueries(),
onError: () => props.setNotice("清空示例失败，请再试一次。"),
});
const resetAll = useMutation({
mutationFn: () => api.resetAll({}),
onSuccess: () => {
setConfirmReset(false);
queryClient.invalidateQueries();
},
onError: () => props.setNotice("清空记录失败，请再试一次。"),
});

return (
<div className="space-y-8">
<IslandHero data={data} />

<div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
<button type="button" onClick={props.onCards} className="col-span-2 rounded-full bg-[var(--accent)] px-6 py-3 text-base font-semibold text-[var(--on-accent)] sm:flex-none">
开始闪卡{data.dueCount > 0? `（${data.dueCount} 个待复习）`: ""}
</button>
<button type="button" onClick={props.onQuiz} className="rounded-full border border-[var(--accent)] px-6 py-3 font-semibold text-[var(--accent)]">
来一轮测验
</button>
<button
type="button"
onClick={props.onCheckIn}
disabled={data.checkedInToday || props.checkingIn}
className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3 font-medium disabled:opacity-60"
>
{data.checkedInToday? "今日已打卡 ✓": "今日打卡"}
</button>
</div>

<section aria-label="今日进度" className="rounded-3xl bg-[var(--surface)] p-5">
<h2 className="font-display text-lg font-bold">今日进度</h2>
<div className="mt-4 space-y-4">
<ProgressBar label="新词" value={data.todayNew} target={data.profile?.dailyNew?? 10} color="var(--accent)" />
<ProgressBar label="复习" value={data.todayReview} target={data.dueCount + data.todayReview} color="var(--coral)" />
<ProgressBar label="测验答题" value={data.todayQuiz} target={10} color="var(--gold)" />
</div>
<p className="mt-4 text-sm text-[var(--dim)]">
累计学过 {data.learnedTotal} 词 · 已掌握 {data.masteredTotal} 词 · 错题本 {data.mistakeCount} 个待攻克
{data.mistakeCount > 0 && (
<button type="button" onClick={props.onMistakes} className="ml-2 font-medium text-[var(--coral)] underline underline-offset-2">
去攻克
</button>
)}
</p>
</section>

<section aria-label="近十四天学习量" className="rounded-3xl bg-[var(--surface)] p-5">
<div className="flex items-baseline justify-between">
<h2 className="font-display text-lg font-bold">近 14 天</h2>
<span className="text-xs text-[var(--dim)]">新词 + 复习 + 测验</span>
</div>
<div className="mt-4 flex h-32 items-end gap-1.5" role="img" aria-label={`近十四天学习量，最高一天 ${maxDay} 次`}>
{data.last14.map((d) => (
<div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}：新词 ${d.newCount}，复习 ${d.reviewCount}，测验 ${d.quizCount}`}>
<span className="text-[10px] text-[var(--dim)]">{d.total > 0? d.total: ""}</span>
<div
className="w-full rounded-t-md"
style={{
height: `${Math.max(4, (d.total / maxDay) * 84)}px`,
background: d.date === props.today? "var(--coral)": d.total > 0? "var(--accent)": "var(--border)",
}}
/>
<span className="text-[10px] text-[var(--dim)]">{Number(d.date.slice(8))}</span>
</div>
))}
</div>
</section>

<section aria-label="分级词库进度">
<h2 className="font-display text-lg font-bold">分级词库</h2>
<div className="mt-3 space-y-2">
{data.decks.map((d) => (
<button
key={d.id}
type="button"
aria-label={`查看${d.label}词库`}
onClick={() => props.onLibrary(d.id)}
className="flex w-full items-center gap-4 rounded-2xl bg-[var(--surface)] px-5 py-4 text-left"
>
<div className="min-w-0 flex-1">
<p className="font-semibold">
{d.label}
{data.profile?.goal === d.id && <span className="ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs text-[var(--accent)]">当前目标</span>}
</p>
<p className="mt-0.5 text-xs text-[var(--dim)]">{d.sub}</p>
<div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]">
<div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(d.learned / d.total) * 100}%`}} />
</div>
</div>
<div className="shrink-0 text-right text-sm">
<p className="font-bold">
{d.learned}
<span className="font-normal text-[var(--dim)]"> / {d.total}</span>
</p>
<p className="text-xs text-[var(--dim)]">掌握 {d.mastered}{d.due > 0? ` · 待复习 ${d.due}`: ""}</p>
</div>
</button>
))}
</div>
</section>

{data.recentQuiz.length > 0 && (
<section aria-label="最近测验">
<h2 className="font-display text-lg font-bold">最近测验</h2>
<ul className="mt-3 divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] px-5">
{data.recentQuiz.map((q, i) => (
<li key={`${q.at}-${i}`} className="flex items-center justify-between py-3 text-sm">
<span>{q.deckLabel}</span>
<span className="text-[var(--dim)]">{new Date(q.at).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric"})}</span>
<span className="font-bold">
{q.correct} / {q.total} 分
</span>
</li>
))}
</ul>
</section>
)}

<section aria-label="学习设置" className="rounded-3xl bg-[var(--surface)] p-5">
<h2 className="font-display text-lg font-bold">学习设置</h2>
<p className="mt-1 text-sm text-[var(--dim)]">目标词库</p>
<div className="mt-2 flex flex-wrap gap-2">
{DECK_OPTIONS.map((d) => (
<button
key={d.id}
type="button"
aria-label={`设置目标 ${d.label}`}
aria-pressed={goal === d.id}
onClick={() => setGoal(d.id)}
className={`rounded-full border px-4 py-2 text-sm font-medium ${
goal === d.id? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]": "border-[var(--border)] text-[var(--dim)]"
}`}
>
{d.label}
</button>
))}
</div>
<p className="mt-4 text-sm text-[var(--dim)]">每日新词量</p>
<div className="mt-2 flex gap-2">
{[5, 10, 15, 20].map((n) => (
<button
key={n}
type="button"
aria-label={`设置每天 ${n} 个新词`}
aria-pressed={dailyNew === n}
onClick={() => setDailyNew(n)}
className={`rounded-full border px-4 py-2 text-sm font-medium ${
dailyNew === n? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]": "border-[var(--border)] text-[var(--dim)]"
}`}
>
{n} 个
</button>
))}
<button type="button" onClick={() => props.onSaveProfile(goal, dailyNew)} className="ml-auto rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-[var(--on-accent)]">
保存设置
</button>
</div>
<div className="mt-6 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
{data.hasExamples? (
<button type="button" onClick={() => clearExamples.mutate()} disabled={clearExamples.isPending} className="rounded-full border border-[var(--coral)] px-4 py-2 text-sm font-medium text-[var(--coral)] disabled:opacity-60">
一键清空示例数据
</button>
): (
<button type="button" onClick={props.onLoadExamples} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium">
载入示例数据
</button>
)}
{confirmReset? (
<>
<span className="self-center text-sm text-[var(--coral)]">确定清空全部学习记录？</span>
<button type="button" onClick={() => resetAll.mutate()} disabled={resetAll.isPending} className="rounded-full bg-[var(--coral)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
确定清空
</button>
<button type="button" onClick={() => setConfirmReset(false)} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">
取消
</button>
</>
): (
<button type="button" onClick={() => setConfirmReset(true)} className="rounded-full px-4 py-2 text-sm text-[var(--dim)]">
清空全部学习记录
</button>
)}
</div>
</section>
</div>
);
}

type Grade = "again" | "hard" | "good" | "easy";
const GRADES: { id: Grade; label: string; hint: string; color: string }[] = [
  { id: "again", label: "忘了", hint: "进错题本", color: "var(--coral)" },
  { id: "hard", label: "模糊", hint: "明天再见", color: "var(--gold)" },
  { id: "good", label: "记得", hint: "按计划复习", color: "var(--accent)" },
  { id: "easy", label: "简单", hint: "拉长间隔", color: "#2e9e6b" },
];

function Cards(props: { today: string; goal: DeckId; onQuiz: () => void; onHome: () => void; setNotice: (s: string) => void }) {
  const queryClient = useQueryClient();
  const [deck, setDeck] = useState<DeckId>(props.goal);
  const queue = useQuery({
    queryKey: ["queue", props.today, deck],
    queryFn: () => api.getQueue({ today: props.today, deck }),
  });
  const [session, setSession] = useState<{ word: WordItem; kind: "review" | "new" }[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [graded, setGraded] = useState<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const [requeues, setRequeues] = useState<Record<string, number>>({});

  const grade = useMutation({
    mutationFn: (v: { wordId: string; grade: Grade }) => api.gradeWord({ wordId: v.wordId, grade: v.grade, today: props.today }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    onError: () => props.setNotice("打分保存失败，这张卡可能没记上。"),
  });

  const start = () => {
    if (!queue.data) return;
    const items = [
      ...queue.data.reviews.map((word) => ({ word, kind: "review" as const })),
      ...queue.data.fresh.map((word) => ({ word, kind: "new" as const })),
    ];
    setSession(items);
    setIndex(0);
    setFlipped(false);
    setGraded({ again: 0, hard: 0, good: 0, easy: 0 });
    setRequeues({});
  };

  if (!session) {
    const reviews = queue.data?.reviews.length ?? 0;
    const fresh = queue.data?.fresh.length ?? 0;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">单词闪卡</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">到期复习排在前面，新词跟在后面。翻卡后按记忆程度打分，系统自动排下次复习。</p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="选择词库">
          {DECK_OPTIONS.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-label={`闪卡词库 ${d.label}`}
              aria-pressed={deck === d.id}
              onClick={() => setDeck(d.id)}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${
                deck === d.id ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <section className="rounded-3xl bg-[var(--surface)] p-6 text-center">
          {queue.isPending ? (
            <p className="text-[var(--dim)]">正在准备卡片…</p>
          ) : reviews + fresh === 0 ? (
            <>
              <p className="font-display text-xl font-bold">这一组已经学完了</p>
              <p className="mt-2 text-sm text-[var(--dim)]">没有到期复习，这个词库的新词也学完了。换个词库，或去测验检验一下。</p>
              <button type="button" onClick={props.onQuiz} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--on-accent)]">
                去测验
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-[var(--dim)]">本组共 {reviews + fresh} 张</p>
              <p className="font-display mt-2 text-3xl font-bold">
                {reviews} 复习 · {fresh} 新词
              </p>
              <button type="button" onClick={start} className="mt-5 rounded-full bg-[var(--accent)] px-8 py-3 text-base font-semibold text-[var(--on-accent)]">
                开始翻卡
              </button>
            </>
          )}
        </section>
      </div>
    );
  }

  if (index >= session.length) {
    const total = graded.again + graded.hard + graded.good + graded.easy;
    return (
      <section className="rounded-3xl bg-[var(--surface)] p-6 text-center">
        <p className="font-display text-2xl font-bold">本组完成 🎉</p>
        <p className="mt-2 text-sm text-[var(--dim)]">
          共翻 {total} 次 · 记得 {graded.good + graded.easy} · 模糊 {graded.hard} · 忘了 {graded.again}
          {graded.again > 0 ? "（忘了的已进错题本，会回流到复习队列）" : ""}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSession(null);
              queryClient.invalidateQueries({ queryKey: ["queue"] });
            }}
            className="rounded-full bg-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--on-accent)]"
          >
            再来一组
          </button>
          <button type="button" onClick={props.onQuiz} className="rounded-full border border-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--accent)]">
            测验一下
          </button>
          <button type="button" onClick={props.onHome} className="rounded-full border border-[var(--border)] px-6 py-2.5 font-medium">
            回今日
          </button>
        </div>
      </section>
    );
  }

  const current = session[index] as { word: WordItem; kind: "review" | "new" };
  const w = current.word;

  const doGrade = (g: Grade) => {
    grade.mutate({ wordId: w.id, grade: g });
    setGraded((prev) => ({ ...prev, [g]: prev[g] + 1 }));
    if (g === "again" && (requeues[w.id] ?? 0) < 2) {
      setRequeues((prev) => ({ ...prev, [w.id]: (prev[w.id] ?? 0) + 1 }));
      setSession((prev) => (prev ? [...prev, current] : prev));
    }
    setFlipped(false);
    setIndex((i) => i + 1);
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between text-sm text-[var(--dim)]">
        <span>
          第 {Math.min(index + 1, session.length)} / {session.length} 张
        </span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${current.kind === "review" ? "bg-[var(--coral)] text-white" : "bg-[var(--surface-alt)] text-[var(--accent)]"}`}>
          {current.kind === "review" ? "到期复习" : "新词"} · {w.deckLabel}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface)]" role="progressbar" aria-label="本组进度" aria-valuenow={index} aria-valuemax={session.length}>
        <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${(index / session.length) * 100}%` }} />
      </div>

      <div className="flip-scene h-80 sm:h-96">
        <div className={`flip-inner ${flipped ? "flipped" : ""}`}>
          <button
            type="button"
            aria-label={`闪卡 ${w.word}，点按翻面看释义`}
            onClick={() => setFlipped(true)}
            className="flip-face flex w-full flex-col items-center justify-center rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm"
          >
            <span className="font-word text-4xl font-bold tracking-tight sm:text-5xl">{w.word}</span>
            <span className="font-word mt-3 text-lg text-[var(--dim)]">{w.phonetic}</span>
            <span className="mt-1 text-sm text-[var(--dim)]">{w.pos}</span>
            <span className="mt-8 text-sm text-[var(--accent)]">先在心里想释义，点卡片翻面</span>
          </button>
          <div className="flip-face flip-back flex flex-col items-center justify-center rounded-3xl bg-[var(--accent)] p-6 text-center text-[var(--on-accent)] shadow-sm">
            <span className="font-word text-2xl font-bold">{w.word}</span>
            <span className="mt-2 text-2xl font-semibold">{w.meaning}</span>
            <p className="mt-5 max-w-md leading-6">{w.example}</p>
            <p className="mt-1 text-sm opacity-80">{w.exampleZh}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2">
        <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => speak(w.word)} className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium">
          <Icon path={ICONS.sound} /> 朗读
        </button>
        {!flipped && (
          <button type="button" onClick={() => setFlipped(true)} className="rounded-full bg-[var(--accent)] px-6 py-2 font-semibold text-[var(--on-accent)]">
            看释义
          </button>
        )}
      </div>

      {flipped && (
        <div className="grid grid-cols-4 gap-2" aria-label="记忆程度打分">
          {GRADES.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-label={`打分 ${g.label}`}
              onClick={() => doGrade(g.id)}
              className="rounded-2xl bg-[var(--surface)] px-2 py-3 text-center"
              style={{ borderTop: `4px solid ${g.color}` }}
            >
              <span className="block text-base font-bold">{g.label}</span>
              <span className="mt-0.5 block text-[11px] text-[var(--dim)]">{g.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Question = ApiResponse<typeof api, "getQuiz">["questions"][number];
type QuizResult = ApiResponse<typeof api, "submitQuiz">;

function Quiz(props: {
  today: string;
  goal: DeckId;
  scope: QuizScope;
  setScope: (s: QuizScope) => void;
  onCards: () => void;
  onMistakes: () => void;
  setNotice: (s: string) => void;
}) {
  const queryClient = useQueryClient();
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [answers, setAnswers] = useState<{ wordId: string; chosen: string }[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);

  const startQuiz = useMutation({
    mutationFn: () => api.getQuiz({ today: props.today, scope: props.scope, count }),
    onSuccess: (data) => {
      if (data.questions.length === 0) {
        props.setNotice("暂时没有可测的词，先去闪卡学几个吧。");
        return;
      }
      setQuestions(data.questions);
      setIndex(0);
      setSelected(null);
      setAnswers([]);
      setResult(null);
    },
    onError: () => props.setNotice("生成测验失败，请再试一次。"),
  });

  const submit = useMutation({
    mutationFn: (finalAnswers: { wordId: string; chosen: string }[]) =>
      api.submitQuiz({ today: props.today, scope: props.scope, answers: finalAnswers }),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries();
    },
    onError: () => props.setNotice("提交评分失败，成绩可能没记上。"),
  });

  if (result) {
    const pct = result.total > 0 ? Math.round((result.correct / result.total) * 100) : 0;
    const wrong = result.results.filter((r) => !r.correct);
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <section className="rounded-3xl bg-[var(--surface)] p-6 text-center">
          <p className="text-sm text-[var(--dim)]">测验成绩</p>
          <p className="font-display mt-1 text-5xl font-bold">
            {result.correct}
            <span className="text-2xl text-[var(--dim)]"> / {result.total}</span>
          </p>
          <p className="mt-2 font-medium text-[var(--accent)]">
            {pct >= 90 ? "太稳了，这批词基本拿下。" : pct >= 70 ? "不错，错的几个已经回流复习。" : pct >= 50 ? "有进步空间，错题已回流，明天再战。" : "别灰心，错题都进错题本了，闪卡里会再遇见。"}
          </p>
          <div className="mx-auto mt-4 h-3 max-w-xs overflow-hidden rounded-full bg-[var(--surface-alt)]">
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
          </div>
        </section>
        {wrong.length > 0 && (
          <section aria-label="答错的词" className="rounded-3xl bg-[var(--surface)] p-5">
            <h2 className="font-display text-lg font-bold">答错 {wrong.length} 个 · 已进错题本并回流今日复习</h2>
            <ul className="mt-3 space-y-3">
              {wrong.map((r) => (
                <li key={r.wordId} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                  <span className="font-word text-base font-bold">{r.word}</span>
                  <span className="text-[var(--coral)]">你选：{r.chosen}</span>
                  <span className="font-medium text-[var(--accent)]">正解：{r.rightMeaning}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => startQuiz.mutate()} disabled={startQuiz.isPending} className="rounded-full bg-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-60">
            再来一轮
          </button>
          <button type="button" onClick={props.onCards} className="rounded-full border border-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--accent)]">
            去闪卡复习
          </button>
          {wrong.length > 0 && (
            <button type="button" onClick={props.onMistakes} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-2.5 font-medium">
              看错题本
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!questions) {
    const scopes: { id: QuizScope; label: string; sub: string }[] = [
      { id: "goal", label: "目标词库", sub: "优先抽错题与到期词" },
      { id: "mistakes", label: "错题优先", sub: "专攻错题本" },
      { id: "all", label: "混合挑战", sub: "五级词库随机抽" },
    ];
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">单词测验</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">四选一选释义。答错的词自动进错题本，并回流到今日复习队列。</p>
        </div>
        <div className="space-y-2" aria-label="选择测验范围">
          {scopes.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label={`测验范围 ${s.label}`}
              aria-pressed={props.scope === s.id}
              onClick={() => props.setScope(s.id)}
              className={`flex w-full items-center justify-between rounded-2xl px-5 py-4 text-left ${
                props.scope === s.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"
              }`}
            >
              <span className="font-semibold">{s.label}</span>
              <span className={`text-sm ${props.scope === s.id ? "opacity-80" : "text-[var(--dim)]"}`}>{s.sub}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2" aria-label="选择题量">
          <span className="text-sm text-[var(--dim)]">题量</span>
          {[5, 10, 20].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} 道题`}
              aria-pressed={count === n}
              onClick={() => setCount(n)}
              className={`rounded-full border px-4 py-2 font-medium ${
                count === n ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
              }`}
            >
              {n} 题
            </button>
          ))}
        </div>
        <button type="button" onClick={() => startQuiz.mutate()} disabled={startQuiz.isPending} className="w-full rounded-full bg-[var(--accent)] py-3 text-base font-semibold text-[var(--on-accent)] disabled:opacity-60">
          {startQuiz.isPending ? "正在出题…" : "开始测验"}
        </button>
      </div>
    );
  }

  const q = questions[index] as Question;
  const isLast = index === questions.length - 1;
  const next = () => {
    if (!selected) return;
    const finalAnswers = [...answers, { wordId: q.wordId, chosen: selected }];
    if (isLast) {
      setAnswers(finalAnswers);
      submit.mutate(finalAnswers);
    } else {
      setAnswers(finalAnswers);
      setIndex(index + 1);
      setSelected(null);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between text-sm text-[var(--dim)]">
        <span>
          第 {index + 1} / {questions.length} 题
        </span>
        <span>{q.deckLabel}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface)]" role="progressbar" aria-label="测验进度" aria-valuenow={index} aria-valuemax={questions.length}>
        <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${(index / questions.length) * 100}%` }} />
      </div>
      <section className="rounded-3xl bg-[var(--surface)] p-6 text-center">
        <p className="font-word text-4xl font-bold">{q.word}</p>
        <p className="font-word mt-2 text-[var(--dim)]">
          {q.phonetic} · {q.pos}
        </p>
        <button type="button" aria-label={`朗读 ${q.word}`} onClick={() => speak(q.word)} className="mx-auto mt-3 flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-1.5 text-sm font-medium">
          <Icon path={ICONS.sound} /> 朗读
        </button>
      </section>
      <div className="space-y-2" aria-label="选项">
        {q.options.map((opt) => {
          const isCorrect = opt === q.correct;
          const isChosen = opt === selected;
          let cls = "bg-[var(--surface)] border-[var(--border)]";
          if (selected && isCorrect) cls = "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]";
          else if (selected && isChosen && !isCorrect) cls = "bg-[var(--coral)] text-white border-[var(--coral)]";
          else if (selected) cls = "bg-[var(--surface)] border-[var(--border)] opacity-60";
          return (
            <button
              key={opt}
              type="button"
              aria-label={`选项 ${opt}`}
              disabled={Boolean(selected)}
              onClick={() => setSelected(opt)}
              className={`w-full rounded-2xl border px-5 py-3.5 text-left text-base font-medium ${cls}`}
            >
              {opt}
              {selected && isCorrect ? " ✓" : selected && isChosen ? " ✗" : ""}
            </button>
          );
        })}
      </div>
      {selected && (
        <div className="rounded-2xl bg-[var(--surface-alt)] px-5 py-4 text-sm leading-6">
          <p className={selected === q.correct ? "font-semibold text-[var(--accent)]" : "font-semibold text-[var(--coral)]"}>
            {selected === q.correct ? "答对了！" : `答错了，正解是「${q.correct}」，这个词会回流到今日复习。`}
          </p>
          <p className="mt-1 text-[var(--dim)]">{q.example}</p>
        </div>
      )}
      <button
        type="button"
        onClick={next}
        disabled={!selected || submit.isPending}
        className="w-full rounded-full bg-[var(--accent)] py-3 text-base font-semibold text-[var(--on-accent)] disabled:opacity-50"
      >
        {submit.isPending ? "正在评分…" : isLast ? "交卷看成绩" : "下一题"}
      </button>
    </div>
  );
}

function Mistakes(props: { onQuiz: () => void; onCards: () => void; setNotice: (s: string) => void }) {
  const queryClient = useQueryClient();
  const mistakes = useQuery({ queryKey: ["mistakes"], queryFn: () => api.listMistakes({}) });
  const resolve = useMutation({
    mutationFn: (v: { wordId: string; resolved: boolean }) => api.resolveMistake(v),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: () => props.setNotice("操作失败，请再试一次。"),
  });
  const open = mistakes.data?.open ?? [];
  const resolved = mistakes.data?.resolved ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">错题本</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">测验答错、闪卡打「忘了」的词都在这里，并已回流到复习队列。</p>
        </div>
        {open.length > 0 && (
          <div className="flex gap-2">
            <button type="button" onClick={props.onQuiz} className="rounded-full bg-[var(--coral)] px-5 py-2.5 font-semibold text-white">
              错题测验
            </button>
            <button type="button" onClick={props.onCards} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 font-medium">
              闪卡复习
            </button>
          </div>
        )}
      </div>

      {mistakes.isPending && <p className="text-[var(--dim)]">正在翻错题本…</p>}
      {mistakes.data && open.length === 0 && (
        <section className="rounded-3xl bg-[var(--surface)] p-8 text-center">
          <p className="font-display text-xl font-bold">错题本是空的</p>
          <p className="mt-2 text-sm text-[var(--dim)]">说明最近记得很牢。去测验里挑战一下混合题，错的会自动收进来。</p>
        </section>
      )}
      <div className="space-y-2">
        {open.map((w) => (
          <article key={w.id} className="rounded-2xl bg-[var(--surface)] px-5 py-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-word text-xl font-bold">{w.word}</span>
              <span className="font-word text-sm text-[var(--dim)]">{w.phonetic}</span>
              <span className="text-sm text-[var(--dim)]">{w.pos}</span>
              <span className="rounded-full bg-[var(--coral)] px-2 py-0.5 text-xs font-bold text-white">错 {w.wrongCount} 次</span>
              <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs text-[var(--dim)]">{w.deckLabel}</span>
              {w.isExample && <span className="rounded-full bg-[var(--sand)] px-2 py-0.5 text-xs font-medium text-[var(--text)]">示例</span>}
            </div>
            <p className="mt-1.5 font-medium">{w.meaning}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {w.example}（{w.exampleZh}）
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => speak(w.word)} className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm">
                <Icon path={ICONS.sound} /> 朗读
              </button>
              <button
                type="button"
                aria-label={`把 ${w.word} 标记为已攻克`}
                onClick={() => resolve.mutate({ wordId: w.id, resolved: true })}
                className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-[var(--on-accent)]"
              >
                已攻克
              </button>
              {w.dueDate && <span className="text-xs text-[var(--dim)]">下次复习 {w.dueDate.slice(5)}</span>}
            </div>
          </article>
        ))}
      </div>

      {resolved.length > 0 && (
        <section aria-label="已攻克的错题">
          <h2 className="font-display text-lg font-bold">已攻克（{resolved.length}）</h2>
          <div className="mt-3 space-y-2">
            {resolved.map((w) => (
              <article key={w.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-[var(--surface)] px-5 py-3 opacity-75">
                <span className="font-word font-bold">{w.word}</span>
                <span className="text-sm text-[var(--dim)]">{w.meaning}</span>
                {w.isExample && <span className="rounded-full bg-[var(--sand)] px-2 py-0.5 text-xs">示例</span>}
                <button
                  type="button"
                  aria-label={`把 ${w.word} 放回错题本`}
                  onClick={() => resolve.mutate({ wordId: w.id, resolved: false })}
                  className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-sm"
                >
                  放回错题本
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Library(props: { today: string; deck: DeckId | "all"; setDeck: (d: DeckId | "all") => void; setNotice: (s: string) => void }) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "unlearned" | "learning" | "mastered">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const words = useQuery({
    queryKey: ["words", props.deck, query, filter],
    queryFn: () => api.listWords({ deck: props.deck, query, filter }),
  });
  const setStatus = useMutation({
    mutationFn: (v: { wordId: string; action: "mastered" | "reviewToday" | "reset" }) =>
      api.setWordStatus({ wordId: v.wordId, action: v.action, today: props.today }),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: () => props.setNotice("操作失败，请再试一次。"),
  });

  const statusMeta: Record<string, { label: string; cls: string }> = {
    unlearned: { label: "未学", cls: "bg-[var(--surface-alt)] text-[var(--dim)]" },
    learning: { label: "学习中", cls: "bg-[var(--sand)] text-[var(--text)]" },
    review: { label: "复习中", cls: "bg-[var(--surface-alt)] text-[var(--accent)]" },
    mastered: { label: "已掌握", cls: "bg-[var(--accent)] text-[var(--on-accent)]" },
  };
  const filters: { id: typeof filter; label: string }[] = [
    { id: "all", label: "全部" },
    { id: "unlearned", label: "未学" },
    { id: "learning", label: "学习中" },
    { id: "mastered", label: "已掌握" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">分级词库</h1>
        <p className="mt-1 text-sm text-[var(--dim)]">五级共 150 词。点开任意词看例句，也可以手动标记掌握状态。</p>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="按词库筛选">
        <button
          type="button"
          aria-label="全部词库"
          aria-pressed={props.deck === "all"}
          onClick={() => props.setDeck("all")}
          className={`rounded-full border px-4 py-2 text-sm font-medium ${props.deck === "all" ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
        >
          全部
        </button>
        {DECK_OPTIONS.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-label={`词库 ${d.label}`}
            aria-pressed={props.deck === d.id}
            onClick={() => props.setDeck(d.id)}
            className={`rounded-full border px-4 py-2 text-sm font-medium ${props.deck === d.id ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
          >
            {d.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          {...FIELDS.listWords.query}
          aria-label="搜索单词或释义"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索单词或中文释义"
          className="min-w-44 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base outline-none focus:border-[var(--accent)]"
        />
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-label={`状态筛选 ${f.label}`}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full border px-3.5 py-2 text-sm font-medium ${filter === f.id ? "border-[var(--accent)] bg-[var(--surface-alt)] text-[var(--accent)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {words.isPending && <p className="text-[var(--dim)]">正在打开词库…</p>}
      {words.data && words.data.words.length === 0 && (
        <p className="rounded-3xl bg-[var(--surface)] p-8 text-center text-[var(--dim)]">没有符合条件的词，换个关键词或筛选试试。</p>
      )}
      <div className="grid gap-2 md:grid-cols-2">
        {(words.data?.words ?? []).map((w) => {
          const meta = statusMeta[w.status] ?? (statusMeta.unlearned as { label: string; cls: string });
          const open = expanded === w.id;
          return (
            <article key={w.id} className="rounded-2xl bg-[var(--surface)] px-5 py-4">
              <button
                type="button"
                aria-label={`${open ? "收起" : "展开"} ${w.word}`}
                aria-expanded={open}
                onClick={() => setExpanded(open ? null : w.id)}
                className="w-full text-left"
              >
                <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="font-word text-lg font-bold">{w.word}</span>
                  <span className="font-word text-sm text-[var(--dim)]">{w.phonetic}</span>
                  <span className="text-sm text-[var(--dim)]">{w.pos}</span>
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${meta.cls}`}>{meta.label}</span>
                </span>
                <span className="mt-1 block font-medium">{w.meaning}</span>
                <span className="mt-0.5 block text-xs text-[var(--dim)]">
                  {w.deckLabel}
                  {w.dueDate ? ` · 下次复习 ${w.dueDate.slice(5)}` : ""}
                  {w.isExample ? " · 示例" : ""}
                </span>
              </button>
              {open && (
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  <p className="text-sm leading-6">{w.example}</p>
                  <p className="text-sm text-[var(--dim)]">{w.exampleZh}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => speak(w.word)} className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm">
                      <Icon path={ICONS.sound} /> 朗读
                    </button>
                    <button type="button" aria-label={`标记 ${w.word} 已掌握`} onClick={() => setStatus.mutate({ wordId: w.id, action: "mastered" })} className="rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-semibold text-[var(--on-accent)]">
                      已掌握
                    </button>
                    <button type="button" aria-label={`把 ${w.word} 加入今日复习`} onClick={() => setStatus.mutate({ wordId: w.id, action: "reviewToday" })} className="rounded-full border border-[var(--accent)] px-3.5 py-1.5 text-sm font-medium text-[var(--accent)]">
                      加入今日复习
                    </button>
                    {w.status !== "unlearned" && (
                      <button type="button" aria-label={`重置 ${w.word} 为未学`} onClick={() => setStatus.mutate({ wordId: w.id, action: "reset" })} className="rounded-full px-3 py-1.5 text-sm text-[var(--dim)]">
                        重置
                      </button>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
