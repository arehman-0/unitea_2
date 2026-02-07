const { createClient } = require("@supabase/supabase-js");
const { config } = require("../config");

if (!config.supabaseUrl || !config.supabaseServiceKey) {
  console.warn("SUPABASE_URL or SUPABASE_SERVICE_KEY not set; database calls will fail.");
}

const supabase = createClient(config.supabaseUrl || "", config.supabaseServiceKey || "", {
  auth: { persistSession: false }
});

module.exports = { supabase };
