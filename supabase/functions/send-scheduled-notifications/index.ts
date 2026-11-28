import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

interface UserProfileRow {
  user_id: string;
  preferred_language: 'id' | 'en' | null;
  games_played: number;
  quest_xp: number;
  notif_enabled: boolean;
  notif_daily: boolean;
  notif_weekly: boolean;
  notif_study_tip: boolean;
  notif_time_preset: 'morning' | 'afternoon' | 'evening';
  notif_timezone: string | null;
  notif_study_topic: string | null;
  last_played_at: string | null;
  last_learned_at: string | null;
  last_daily_notif_at: string | null;
  last_weekly_notif_at: string | null;
  last_study_notif_at: string | null;
  ignored_notif_streak: number;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  platform: string;
}

const TRICK_TITLES: Record<string, { id: string; en: string }> = {
  add_left_to_right: { id: 'Tambah Kiri ke Kanan', en: 'Left-to-Right Addition' },
  sub_round_bridge: { id: 'Pengurangan Jembatan Bulat', en: 'Round-Bridge Subtraction' },
  mul_by_5: { id: 'Perkalian 5 Sekejap', en: 'Instant ×5 Trick' },
  mul_by_9: { id: 'Perkalian 9 Pakai 10 − 1', en: 'Multiply by 9 via ×10 − n' },
  mul_by_11: { id: 'Perkalian 11 Dua Digit', en: '2-Digit ×11 Trick' },
  mul_teens: { id: 'Perkalian Belasan (11–19)', en: 'Teens Multiplication (11–19)' },
  div_by_5: { id: 'Pembagian 5 Kilat', en: 'Instant ÷5 Trick' },
  square_ends_5: { id: 'Kuadrat Berakhiran 5', en: 'Squaring Numbers Ending in 5' },
  diff_of_squares: { id: 'Perkalian Simetris (a−b)(a+b)', en: 'Symmetric Multiplication (a−b)(a+b)' },
  pct_blocks: { id: 'Persentase Blok 10% & Pecahan', en: '10% Blocks & Fraction Percentages' },
  sqrt_4digit: { id: 'Akar Kuadrat 3–4 Digit Kilat', en: 'Fast 3–4 Digit Square Roots' },
  div_by_25_insane: { id: 'Pembagian 25 (Hasil 2 Desimal)', en: 'Divide by 25 (2-Decimal Exact)' },
  div_dec_patterns: { id: 'Hafalan Pola Desimal ÷3, ÷6, ÷8, ÷9', en: 'Decimal Ending Patterns ÷3, ÷6, ÷8, ÷9' },
  mod_fast_multiple: { id: 'Modulo Buang Kelipatan 10×', en: 'Modulo via Drop-10× Multiples' },
};

function getLocalParts(now: Date, timeZone: string) {
  let validTz = timeZone || 'Asia/Jakarta';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: validTz });
  } catch {
    validTz = 'Asia/Jakarta';
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: validTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const hourRaw = Number(pick('hour'));
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(pick('minute'));
  const dateStr = `${pick('year')}-${pick('month')}-${pick('day')}`;
  const isSunday = pick('weekday') === 'Sun';
  return { dateStr, hour, minute, isSunday, validTz };
}

function getPresetHour(preset: string): number {
  if (preset === 'morning') return 8;
  if (preset === 'afternoon') return 17;
  return 20;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@mathrush.nekos.my.id';

  const authHeader = req.headers.get('authorization') ?? '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerCronSecret = (req.headers.get('x-cron-secret') ?? '').trim();

  const authorized =
    (serviceRoleKey && constantTimeEquals(bearerToken, serviceRoleKey)) ||
    (cronSecret && constantTimeEquals(headerCronSecret, cronSecret));

  if (!authorized) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!supabaseUrl || !serviceRoleKey || !vapidPublic || !vapidPrivate) {
    return new Response(JSON.stringify({ error: 'Missing VAPID or Supabase secrets' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  const admin = createClient(supabaseUrl, serviceRoleKey);

  const { data: subs, error: subsErr } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, platform')
    .eq('platform', 'web');

  if (subsErr) {
    return new Response(JSON.stringify({ error: subsErr.message }), { status: 500 });
  }

  const subList = (subs ?? []) as PushSubscriptionRow[];
  if (subList.length === 0) {
    return new Response(JSON.stringify({ sent: 0, skipped: 0 }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const subsByUser = new Map<string, PushSubscriptionRow[]>();
  for (const s of subList) {
    const arr = subsByUser.get(s.user_id) ?? [];
    arr.push(s);
    subsByUser.set(s.user_id, arr);
  }

  const userIds = Array.from(subsByUser.keys());
  const { data: profiles, error: profErr } = await admin
    .from('user_profiles')
    .select(
      'user_id, preferred_language, games_played, quest_xp, notif_enabled, notif_daily, notif_weekly, notif_study_tip, notif_time_preset, notif_timezone, notif_study_topic, last_played_at, last_learned_at, last_daily_notif_at, last_weekly_notif_at, last_study_notif_at, ignored_notif_streak'
    )
    .in('user_id', userIds)
    .eq('notif_enabled', true);

  if (profErr) {
    return new Response(JSON.stringify({ error: profErr.message }), { status: 500 });
  }

  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  let sentCount = 0;
  let removedExpired = 0;

  for (const profile of (profiles ?? []) as UserProfileRow[]) {
    const userSubs = subsByUser.get(profile.user_id) ?? [];
    if (userSubs.length === 0) continue;

    const tz = profile.notif_timezone || 'Asia/Jakarta';
    const local = getLocalParts(now, tz);

    // Quiet hours: 21:30 - 07:30 local time
    const totalMinutes = local.hour * 60 + local.minute;
    if (totalMinutes >= 21 * 60 + 30 || totalMinutes < 7 * 60 + 30) {
      continue;
    }

    const presetHour = getPresetHour(profile.notif_time_preset);
    if (local.hour !== presetHour) {
      continue;
    }

    const lang = profile.preferred_language === 'en' ? 'en' : 'id';
    let payload: { title: string; body: string; tag: string; url: string } | null = null;
    const profileUpdates: Record<string, unknown> = {};

    const weeklyCooldownOk =
      !profile.last_weekly_notif_at ||
      (nowMs - Date.parse(profile.last_weekly_notif_at) >= 6 * 86400_000 &&
        getLocalParts(new Date(profile.last_weekly_notif_at), local.validTz).dateStr !== local.dateStr);

    const studyGapOk =
      !profile.last_study_notif_at || nowMs - Date.parse(profile.last_study_notif_at) >= 4 * 86400_000;
    const learnedRecently =
      Boolean(profile.last_learned_at) &&
      nowMs - Date.parse(profile.last_learned_at!) < 24 * 3600_000;

    const playedToday =
      Boolean(profile.last_played_at) &&
      getLocalParts(new Date(profile.last_played_at!), local.validTz).dateStr === local.dateStr;

    const lastDailyLocalDate = profile.last_daily_notif_at
      ? getLocalParts(new Date(profile.last_daily_notif_at), local.validTz).dateStr
      : null;

    const taperDays = (profile.ignored_notif_streak ?? 0) >= 3 ? 3 : 1;
    const dailyCooldownOk =
      lastDailyLocalDate !== local.dateStr &&
      (!profile.last_daily_notif_at ||
        taperDays === 1 ||
        nowMs - Date.parse(profile.last_daily_notif_at) >= taperDays * 86400_000 - 1800_000);

    // Priority 1: Weekly recap (Sunday only, max 1x/week)
    if (profile.notif_weekly && local.isSunday && weeklyCooldownOk) {
      payload =
        lang === 'en'
          ? {
              title: 'Weekly MathRush Recap',
              body: `You have ${profile.games_played} games and ${profile.quest_xp.toLocaleString('en-US')} Quest XP. Run a quick warm-up today!`,
              tag: 'mathrush-weekly',
              url: '/?tab=profile',
            }
          : {
              title: 'Rekap Mingguan MathRush',
              body: `Kamu sudah mencatat ${profile.games_played} game dan ${profile.quest_xp.toLocaleString('id-ID')} Quest XP. Yuk pemanasan sebentar hari ini!`,
              tag: 'mathrush-weekly',
              url: '/?tab=profile',
            };
      profileUpdates.last_weekly_notif_at = nowIso;
    }
    // Priority 2: Study tip (never Sunday, >= 4d gap, skip if learned < 24h)
    else if (profile.notif_study_tip && !local.isSunday && studyGapOk && !learnedRecently) {
      const topicId = profile.notif_study_topic || 'mul_by_5';
      const topicMeta = TRICK_TITLES[topicId];
      const topicName = topicMeta ? topicMeta[lang] : lang === 'en' ? 'Speed Math Trick' : 'Trik Hitung Cepat';
      payload =
        lang === 'en'
          ? {
              title: `Quick Tip: ${topicName}`,
              body: 'Master this 30-second shortcut and drill 5 questions to boost your score.',
              tag: 'mathrush-study',
              url: `/?tab=learn&trick=${encodeURIComponent(topicId)}`,
            }
          : {
              title: `Saran Trik: ${topicName}`,
              body: 'Pelajari trik 30 detik ini lalu coba latihan 5 soal supaya skormu makin naik.',
              tag: 'mathrush-study',
              url: `/?tab=learn&trick=${encodeURIComponent(topicId)}`,
            };
      profileUpdates.last_study_notif_at = nowIso;
    }
    // Priority 3: Daily reminder (auto-skip if played today, auto-taper when ignored >= 3x)
    else if (profile.notif_daily && !playedToday && dailyCooldownOk) {
      payload =
        lang === 'en'
          ? {
              title: 'Time for a 60-Second MathRush!',
              body: 'Keep your mental arithmetic sharp and stay ahead on daily quests.',
              tag: 'mathrush-daily',
              url: '/',
            }
          : {
              title: 'Waktunya Latihan 60 Detik!',
              body: 'Jaga kecepatan hitung otakmu tetap tajam & kejar target misi harian.',
              tag: 'mathrush-daily',
              url: '/',
            };
      profileUpdates.last_daily_notif_at = nowIso;
    }

    if (!payload) continue;

    let deliveredForUser = false;
    for (const sub of userSubs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify(payload)
        );
        sentCount += 1;
        deliveredForUser = true;
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('id', sub.id);
          removedExpired += 1;
        }
      }
    }

    if (deliveredForUser) {
      profileUpdates.ignored_notif_streak = (profile.ignored_notif_streak ?? 0) + 1;
      profileUpdates.updated_at = nowIso;
      await admin.from('user_profiles').update(profileUpdates).eq('user_id', profile.user_id);
    }
  }

  return new Response(JSON.stringify({ sent: sentCount, removedExpired }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
