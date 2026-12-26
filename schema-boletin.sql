-- Cuántos correos de confirmación de las novedades han salido cada día (UTC),
-- para no gastar el cupo diario de Resend. Una cifra: ningún correo ni dato personal.
CREATE TABLE IF NOT EXISTS boletin_envios (
  dia TEXT PRIMARY KEY,
  n   INTEGER NOT NULL DEFAULT 0
);
