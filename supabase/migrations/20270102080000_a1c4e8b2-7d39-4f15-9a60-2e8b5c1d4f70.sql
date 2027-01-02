-- Rend public.feedback.user_id nullable pour les messages de la page Contact
-- envoyés hors session, ou dont l'e-mail saisi n'est pas celui du compte connecté.
-- Additive et non destructive. À appliquer à la main : ce fichier n'est
-- pas exécuté par le dépôt, et n'a pas été appliqué en production.
--
-- Les lignes existantes ne sont pas réécrites. Les policies actuelles
-- (« Users can create feedback » : auth.uid() = user_id) restent en place.
-- Une policy INSERT dédiée autorise uniquement un message contact_page
-- avec user_id NULL et un e-mail présent dans device_info.

ALTER TABLE public.feedback
  ALTER COLUMN user_id DROP NOT NULL;

DROP POLICY IF EXISTS "Anyone can submit contact page feedback" ON public.feedback;

CREATE POLICY "Anyone can submit contact page feedback"
ON public.feedback
FOR INSERT
TO anon, authenticated
WITH CHECK (
  user_id IS NULL
  AND COALESCE(device_info->>'source', '') = 'contact_page'
  AND COALESCE(device_info->>'email', '') <> ''
  AND is_admin_message = false
);

COMMENT ON COLUMN public.feedback.user_id IS
  'Compte rattaché. NULL pour un message de la page Contact sans session, ou dont l''e-mail saisi diffère du compte connecté.';
