-- Ajoute un statut admin sur les messages de support (public.feedback).
-- Additive et non destructive. À appliquer à la main : ce fichier n'est
-- pas exécuté par le dépôt, et n'a pas été appliqué en production.
--
-- Aucune colonne de statut n'existait : le dashboard dérive seulement
-- « en attente » (response IS NULL) et « répondu » (response renseignée),
-- plus read_by_user côté destinataire. Cette colonne permet lu / traite /
-- archive sans modifier les colonnes existantes ni les lignes actuelles
-- (NULL = non marqué).

ALTER TABLE public.feedback
  ADD COLUMN IF NOT EXISTS status text;

ALTER TABLE public.feedback
  DROP CONSTRAINT IF EXISTS feedback_status_check;

ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_status_check
  CHECK (status IS NULL OR status IN ('lu', 'traite', 'archive'));

CREATE INDEX IF NOT EXISTS idx_feedback_status ON public.feedback (status);

COMMENT ON COLUMN public.feedback.status IS
  'Statut admin du message support : lu, traite, archive. NULL = non marqué.';
