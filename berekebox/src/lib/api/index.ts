import type { Api } from "./contract";
import { demoApi } from "./demo";
import { supabaseApi } from "./supabase";

/** Without a database address the app runs on demo data kept on the device. */
export const api: Api = process.env.NEXT_PUBLIC_SUPABASE_URL ? supabaseApi : demoApi;
