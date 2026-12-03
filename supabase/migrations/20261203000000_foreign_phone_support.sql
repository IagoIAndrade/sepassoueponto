-- Suporte a telefone estrangeiro.
-- Estrangeiros são gravados como '+' || dígitos (ex: +351912345678).
-- Qualquer valor SEM '+' (todos os cadastros nacionais existentes) segue exatamente
-- o comportamento anterior: só dígitos, removendo o DDI 55 quando 12+ dígitos.
-- '+55...' continua sendo tratado como nacional.
CREATE OR REPLACE FUNCTION public.normalize_phone(p_phone text)
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
    v_phone text;
BEGIN
    IF p_phone IS NULL THEN RETURN NULL; END IF;
    v_phone := regexp_replace(p_phone, '\D', '', 'g');
    IF btrim(p_phone) LIKE '+%' AND v_phone NOT LIKE '55%' AND v_phone <> '' THEN
        RETURN '+' || v_phone;
    END IF;
    IF length(v_phone) >= 12 AND v_phone LIKE '55%' THEN v_phone := substr(v_phone, 3); END IF;
    RETURN v_phone;
END;
$$;
