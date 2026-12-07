#!/usr/bin/env node
// Manage who can open /dashboard. Runs locally with the service-role key.
// Never commit the key; keep it in an ignored env file, e.g. .env.dashboard:
//
//   node --env-file=.env.dashboard scripts/dashboard-users.mjs <command> ...
//
// Required env:
//   SUPABASE_URL                (or VITE_SUPABASE_URL)
//   SUPABASE_SERVICE_ROLE_KEY
//
// Commands:
//   list
//   sync                         upsert rows from DASHBOARD_USERS="email:role,email:role"
//                                (users must already exist in Supabase Auth; never deletes)
//   invite <email> <role> [--redirect-to <url>]
//                                role: author | test | none (none = invite only, no access)
//   remove <email> [--delete-auth]
//   reset-mfa <email>            delete the user's authenticator factors
//
// See docs/dashboard-auth.md.

import { createClient } from "@supabase/supabase-js";

const ROLES = ["author", "test"];

function die(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  die("set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. node --env-file=.env.dashboard ...)");
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith("--")));
const positional = [];
let redirectTo = null;
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === "--redirect-to") {
    redirectTo = rest[++i];
  } else if (!rest[i].startsWith("--")) {
    positional.push(rest[i]);
  }
}

async function findUserByEmail(email) {
  const target = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) die(`listUsers failed: ${error.message}`);
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === target);
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
}

async function upsertMember(user, role) {
  const { error } = await supabase
    .from("dashboard_users")
    .upsert({ user_id: user.id, email: user.email, role }, { onConflict: "user_id" });
  if (error) die(`could not save dashboard_users row for ${user.email}: ${error.message}`);
}

function checkRole(role, allowNone = false) {
  if (ROLES.includes(role) || (allowNone && role === "none")) return;
  die(`role must be one of: ${ROLES.join(", ")}${allowNone ? ", none" : ""}`);
}

function checkRedirect(u) {
  let parsed;
  try {
    parsed = new URL(u);
  } catch {
    die(`--redirect-to is not a valid URL: ${u}`);
  }
  const localhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !localhost) die("--redirect-to must be https");
  if (parsed.pathname !== "/auth/set-password") {
    die("--redirect-to must end with /auth/set-password");
  }
}

async function cmdList() {
  const { data, error } = await supabase
    .from("dashboard_users")
    .select("email, role, user_id, created_at")
    .order("created_at");
  if (error) die(error.message);
  if (!data.length) {
    console.log("No dashboard users.");
    return;
  }
  for (const r of data) {
    const { data: f } = await supabase.auth.admin.mfa.listFactors({ userId: r.user_id });
    const verified = (f?.factors ?? []).filter((x) => x.status === "verified").length;
    console.log(`${r.role.padEnd(7)} ${r.email.padEnd(40)} TOTP factors: ${verified}`);
  }
}

async function cmdSync() {
  const raw = process.env.DASHBOARD_USERS;
  if (!raw) die('set DASHBOARD_USERS="email:role,email:role"');
  const entries = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.lastIndexOf(":");
      if (i < 0) die(`bad DASHBOARD_USERS entry "${s}" (expected email:role)`);
      return { email: s.slice(0, i).trim(), role: s.slice(i + 1).trim() };
    });
  entries.forEach((e) => checkRole(e.role));

  const missing = [];
  const listed = new Set();
  for (const { email, role } of entries) {
    const user = await findUserByEmail(email);
    if (!user) {
      missing.push(email);
      continue;
    }
    await upsertMember(user, role);
    listed.add(user.id);
    console.log(`ok      ${role.padEnd(7)} ${user.email}`);
  }

  const { data: rows } = await supabase.from("dashboard_users").select("user_id, email, role");
  for (const r of rows ?? []) {
    if (!listed.has(r.user_id)) {
      console.log(`note    ${r.role.padEnd(7)} ${r.email} is in the table but not in DASHBOARD_USERS (use "remove" to revoke)`);
    }
  }
  if (missing.length) {
    console.log(`\nNot found in Supabase Auth (invite them first): ${missing.join(", ")}`);
    process.exitCode = 1;
  }
}

async function cmdInvite() {
  const [email, role] = positional;
  if (!email || !role) die("usage: invite <email> <author|test|none> [--redirect-to <url>]");
  checkRole(role, true);
  if (redirectTo) checkRedirect(redirectTo);

  const { data, error } = await supabase.auth.admin.inviteUserByEmail(
    email.trim(),
    redirectTo ? { redirectTo } : undefined,
  );
  if (error) {
    die(
      `invite failed: ${error.message}` +
        (/already/i.test(error.message)
          ? `\nThe user exists. Use "sync" to set their role, or have them use "Forgot password?".`
          : ""),
    );
  }
  console.log(`Invite sent to ${data.user.email}${redirectTo ? ` (link → ${redirectTo})` : " (link → Site URL)"}`);

  if (role !== "none") {
    await upsertMember(data.user, role);
    console.log(`Added to dashboard_users as ${role}.`);
  } else {
    console.log("Not added to dashboard_users (role none).");
  }
}

async function cmdRemove() {
  const [email] = positional;
  if (!email) die("usage: remove <email> [--delete-auth]");
  const user = await findUserByEmail(email);
  if (!user) die(`no Supabase Auth user with email ${email}`);

  const { error } = await supabase.from("dashboard_users").delete().eq("user_id", user.id);
  if (error) die(error.message);
  console.log(`Removed ${user.email} from dashboard_users. Their next dashboard request gets 403.`);

  if (flags.has("--delete-auth")) {
    const { error: delErr } = await supabase.auth.admin.deleteUser(user.id);
    if (delErr) die(`could not delete auth user: ${delErr.message}`);
    console.log(`Deleted the Supabase Auth user ${user.email}.`);
  }
}

async function cmdResetMfa() {
  const [email] = positional;
  if (!email) die("usage: reset-mfa <email>");
  const user = await findUserByEmail(email);
  if (!user) die(`no Supabase Auth user with email ${email}`);

  const { data, error } = await supabase.auth.admin.mfa.listFactors({ userId: user.id });
  if (error) die(error.message);
  if (!data.factors.length) {
    console.log(`${user.email} has no authenticator factors.`);
    return;
  }
  for (const f of data.factors) {
    const { error: delErr } = await supabase.auth.admin.mfa.deleteFactor({ id: f.id, userId: user.id });
    if (delErr) die(`could not delete factor ${f.id}: ${delErr.message}`);
    console.log(`Deleted ${f.factor_type} factor "${f.friendly_name ?? f.id}" (${f.status}).`);
  }
  console.log(`\n${user.email} will be asked to scan a new QR code at their next sign-in.`);
}

const commands = {
  list: cmdList,
  sync: cmdSync,
  invite: cmdInvite,
  remove: cmdRemove,
  "reset-mfa": cmdResetMfa,
};

if (!commands[command]) {
  console.log("Usage: node --env-file=.env.dashboard scripts/dashboard-users.mjs <list|sync|invite|remove|reset-mfa> ...");
  process.exit(command ? 1 : 0);
}
await commands[command]();
