import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@mathrush.nekos.my.id';

  if (!supabaseUrl || !serviceRoleKey || !vapidPublic || !vapidPrivate) {
    return new Response(JSON.stringify({ sent: 0, reason: 'vapid_not_configured' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: { roomCode?: string; finisherPlayerId?: string; finisherName?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const roomCode = (body.roomCode ?? '').trim().toUpperCase();
  const finisherPlayerId = (body.finisherPlayerId ?? '').trim();
  if (!roomCode || !finisherPlayerId) {
    return new Response(JSON.stringify({ error: 'Missing roomCode or finisherPlayerId' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: room, error: roomErr } = await admin
    .from('duel_rooms')
    .select(
      'code, creator_id, creator_name, creator_status, opponent_id, opponent_name, opponent_status'
    )
    .eq('code', roomCode)
    .maybeSingle();

  if (roomErr || !room) {
    return new Response(JSON.stringify({ sent: 0, reason: 'room_not_found' }), {
      status: 404,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const isCreatorFinisher =
    room.creator_id === finisherPlayerId && room.creator_status === 'finished';
  const isOpponentFinisher =
    room.opponent_id === finisherPlayerId && room.opponent_status === 'finished';

  if (!isCreatorFinisher && !isOpponentFinisher) {
    return new Response(JSON.stringify({ sent: 0, reason: 'finisher_not_verified' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const targetUserId = isCreatorFinisher ? room.opponent_id : room.creator_id;
  const targetStatus = isCreatorFinisher ? room.opponent_status : room.creator_status;
  const displayFinisher =
    (isCreatorFinisher ? room.creator_name : room.opponent_name) ||
    body.finisherName ||
    'Lawan';

  if (!targetUserId || !UUID_REGEX.test(targetUserId)) {
    return new Response(JSON.stringify({ sent: 0, reason: 'target_not_registered' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: targetProfile } = await admin
    .from('user_profiles')
    .select('preferred_language, notif_enabled, notif_duel')
    .eq('user_id', targetUserId)
    .maybeSingle();

  if (!targetProfile?.notif_enabled || !targetProfile?.notif_duel) {
    return new Response(JSON.stringify({ sent: 0, reason: 'notifications_disabled' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', targetUserId)
    .eq('platform', 'web');

  const subRows = subs ?? [];
  if (subRows.length === 0) {
    return new Response(JSON.stringify({ sent: 0, reason: 'no_web_subscriptions' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const lang = targetProfile.preferred_language === 'en' ? 'en' : 'id';
  const bothDone = targetStatus === 'finished';

  const payload =
    lang === 'en'
      ? bothDone
        ? {
            title: `Duel #${room.code} Results Ready!`,
            body: `${displayFinisher} just finished! Open now to see who won.`,
            tag: `duel-${room.code}`,
            url: `/?c=${encodeURIComponent(room.code)}`,
          }
        : {
            title: `${displayFinisher} finished Duel #${room.code}!`,
            body: 'Your twin questions are waiting. Beat their score now!',
            tag: `duel-${room.code}`,
            url: `/?c=${encodeURIComponent(room.code)}`,
          }
      : bothDone
      ? {
          title: `Hasil Duel #${room.code} Sudah Keluar!`,
          body: `${displayFinisher} baru saja selesai! Buka untuk lihat pemenangnya.`,
          tag: `duel-${room.code}`,
          url: `/?c=${encodeURIComponent(room.code)}`,
        }
      : {
          title: `${displayFinisher} selesai di Duel #${room.code}!`,
          body: 'Paket soal kembarmu sudah menunggu. Yuk kalahkan skornya sekarang!',
          tag: `duel-${room.code}`,
          url: `/?c=${encodeURIComponent(room.code)}`,
        };

  let sent = 0;
  for (const sub of subRows) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload)
      );
      sent += 1;
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        await admin.from('push_subscriptions').delete().eq('id', sub.id);
      }
    }
  }

  return new Response(JSON.stringify({ sent }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
