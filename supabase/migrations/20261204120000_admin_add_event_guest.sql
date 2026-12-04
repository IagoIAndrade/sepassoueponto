-- Convidado incluído pelo painel administrativo (aba Lista).
--
-- Mesmo modelo do internal_add_event_guest (jogador "fantasma" is_guest + inscrição
-- registration_source = 'guest' + linha em event_guests), mas a decisão é do admin:
-- não exige convidados habilitados, horário de liberação, limite por jogador nem que o
-- responsável esteja inscrito. O responsável é obrigatório porque
-- event_guests.usuario_responsavel_id é NOT NULL.
-- Remoção: admin_remove_registration_v3 cancela a inscrição e o trigger
-- tr_cancel_guest cancela o event_guests correspondente.

CREATE OR REPLACE FUNCTION public.admin_add_event_guest(
  p_event_id uuid,
  p_nome_convidado text,
  p_responsible_player_id uuid,
  p_admin_user_id uuid
)
RETURNS TABLE(out_registration_id uuid, out_list_type public.list_type, out_position_number integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event public.volleyball_events;
  v_name text;
  v_guest_player_id uuid;
  v_list public.list_type;
  v_pos int;
  v_main_cnt int;
  v_reg_id uuid;
  v_guest_id uuid;
BEGIN
  v_name := btrim(regexp_replace(COALESCE(p_nome_convidado, ''), '\s+', ' ', 'g'));
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'invalid_guest_name';
  END IF;

  PERFORM public.lock_event(p_event_id);

  SELECT * INTO v_event FROM public.volleyball_events WHERE id = p_event_id FOR UPDATE;
  IF v_event.id IS NULL THEN RAISE EXCEPTION 'event_not_found'; END IF;
  IF v_event.status IN ('completed', 'cancelled') THEN RAISE EXCEPTION 'event_not_open'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.players
    WHERE id = p_responsible_player_id AND active AND COALESCE(is_guest, false) = false
  ) THEN
    RAISE EXCEPTION 'responsible_player_not_available';
  END IF;

  v_guest_player_id := gen_random_uuid();
  INSERT INTO public.players (id, name, phone, phone_normalized, pin_hash, is_guest)
  VALUES (
    v_guest_player_id,
    v_name,
    'GUEST-' || v_guest_player_id,
    'GUEST-' || v_guest_player_id,
    'guest_no_login',
    true
  );

  SELECT count(*)::int INTO v_main_cnt FROM public.registrations
  WHERE event_id = p_event_id AND list_type = 'main' AND cancelled_at IS NULL;

  IF v_main_cnt < v_event.main_limit THEN
    v_list := 'main';
  ELSE
    v_list := 'wait';
  END IF;

  SELECT COALESCE(max(position_number), 0) + 1 INTO v_pos
  FROM public.registrations
  WHERE event_id = p_event_id AND list_type = v_list AND cancelled_at IS NULL;

  INSERT INTO public.registrations (
    event_id, player_id, list_type, position_number, registered_by_player_id, registration_source
  ) VALUES (
    p_event_id, v_guest_player_id, v_list, v_pos, p_responsible_player_id, 'guest'
  ) RETURNING id INTO v_reg_id;

  INSERT INTO public.event_guests (group_id, event_id, nome_convidado, usuario_responsavel_id, guest_player_id)
  VALUES (v_event.group_id, p_event_id, v_name, p_responsible_player_id, v_guest_player_id)
  RETURNING id INTO v_guest_id;

  INSERT INTO public.admin_actions_log (admin_user_id, action, target_type, target_id, details)
  VALUES (
    p_admin_user_id, 'admin_add_event_guest', 'registration', v_reg_id,
    jsonb_build_object(
      'event_id', p_event_id,
      'group_id', v_event.group_id,
      'guest_name', v_name,
      'guest_id', v_guest_id,
      'responsible_player_id', p_responsible_player_id,
      'list_type', v_list
    )
  );

  out_registration_id := v_reg_id;
  out_list_type := v_list;
  out_position_number := v_pos;
  RETURN NEXT;
END;
$function$;

-- Só o servidor (service role) chama esta função, depois de validar o admin.
REVOKE ALL ON FUNCTION public.admin_add_event_guest(uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_event_guest(uuid, text, uuid, uuid) TO service_role;
