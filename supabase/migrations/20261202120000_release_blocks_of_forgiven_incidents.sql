-- Ocorrências de saída tardia já perdoadas/canceladas ainda mantinham bloqueios ativos em player_blocks.
UPDATE public.player_blocks b
SET active = false, ended_early_at = now()
FROM public.player_incidents i
JOIN public.volleyball_events e ON e.id = i.event_id
WHERE i.incident_type = 'late_leave'
  AND i.status IN ('justified', 'cancelled')
  AND b.active = true
  AND b.player_id = i.player_id
  AND b.group_id = i.group_id
  AND b.reason = 'Saída tardia da rodada ' || e.event_date;
