import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const supabase = createClient(
  'https://vclrgnseaurharsfzdmb.supabase.co',
  'sb_publishable_BFBC5DzAHPwWhcWPMDRRhg_DOEInAeI',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  },
);
