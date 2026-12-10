// Checks that the relations the app embeds still resolve, and that the vote
// function answers. A second path between two tables (for example a join table)
// makes PostgREST answer 300 / PGRST201 and the app shows empty lists.
// Run after every migration that touches reviews, profiles or their neighbours:
//   node --env-file=.env.local scripts/check-review-embeds.mjs
const base = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(2);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const checks = [
  { name: 'reviews -> profiles', url: 'reviews?select=id,profiles(id,username)&limit=1' },
  { name: 'profiles -> reviews', url: 'profiles?select=id,reviews(id)&limit=1' },
  {
    name: 'review_vote_summary()',
    url: 'rpc/review_vote_summary',
    init: { method: 'POST', body: JSON.stringify({ p_review_ids: [0], p_viewer: null }) },
  },
];

let failed = false;
for (const { name, url, init } of checks) {
  try {
    const res = await fetch(`${base}/rest/v1/${url}`, { headers, ...init });
    const ok = res.status === 200;
    if (!ok) {
      failed = true;
      const body = await res.text();
      console.error(`FAIL  ${name}  (HTTP ${res.status})  ${body.slice(0, 300)}`);
    } else {
      console.log(`ok    ${name}`);
    }
  } catch (err) {
    failed = true;
    console.error(`FAIL  ${name}  ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
