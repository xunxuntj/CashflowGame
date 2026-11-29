import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.0';
import { reduceGameState } from '../../../src/engine/GameEngine.ts';
import type { GameAction, GameState } from '../../../src/engine/types.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function secureRandomInt(min: number, max: number): number {
  const range = max - min + 1;
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return min + (buffer[0] % range);
}

function sanitizeAuthoritativeAction(action: GameAction): GameAction {
  if (action.type === 'ROLL_DICE') {
    // Generate dice value and event seed server-side to prevent client tampering.
    return {
      type: 'ROLL_DICE',
      payload: {
        playerId: action.payload.playerId,
        diceValue: secureRandomInt(1, 6),
        eventSeed: secureRandomInt(0, 1_000_000),
      },
    };
  }
  return action;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return jsonResponse({ error: 'Server configuration missing' }, 500);
    }

    const payload = (await req.json()) as {
      roomId?: string;
      expectedVersion?: number;
      action?: GameAction;
    };

    if (!payload.roomId || !payload.action || typeof payload.action.type !== 'string') {
      return jsonResponse({ error: 'Invalid request payload' }, 400);
    }

    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: row, error: fetchError } = await supabase
      .from('game_states')
      .select('state, updated_at')
      .eq('room_id', payload.roomId)
      .single();

    if (fetchError || !row?.state) {
      return jsonResponse({ error: 'Room state not found' }, 404);
    }

    const currentState = row.state as GameState;

    if (
      typeof payload.expectedVersion === 'number' &&
      currentState.version !== payload.expectedVersion
    ) {
      return jsonResponse(
        { error: 'State version conflict. Please retry.', state: currentState },
        409,
      );
    }

    const authoritativeAction = sanitizeAuthoritativeAction(payload.action);
    const nextState = reduceGameState(currentState, authoritativeAction);

    if (nextState === currentState) {
      return jsonResponse(
        { error: 'Action rejected by game rules', state: currentState },
        422,
      );
    }

    // Optimistic concurrency guard using the previous updated_at timestamp.
    const { data: updatedRows, error: updateError } = await supabase
      .from('game_states')
      .update({
        state: nextState,
        updated_at: new Date().toISOString(),
      })
      .eq('room_id', payload.roomId)
      .eq('updated_at', row.updated_at)
      .select('room_id');

    if (updateError) {
      return jsonResponse({ error: updateError.message }, 500);
    }

    if (!updatedRows || updatedRows.length === 0) {
      return jsonResponse(
        { error: 'Concurrent state update detected. Please retry.' },
        409,
      );
    }

    if (nextState.status !== currentState.status) {
      await supabase
        .from('rooms')
        .update({
          status: nextState.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', payload.roomId);
    }

    return jsonResponse({ state: nextState }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 500);
  }
});
