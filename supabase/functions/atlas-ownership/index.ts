
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SITE_URL = "https://tamilselvan2007.github.io/ATLAS";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://tamilselvan2007.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return response({ error: "Method not allowed." }, 405);
  }

  try {
    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "Authentication required." }, 401);
    }

    // Verify the caller's actual Supabase session.
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } =
      await userClient.auth.getUser();

    const user = authData.user;

    if (authError || !user) {
      return response({ error: "Invalid or expired session." }, 401);
    }

    const admin = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const body = await req.json();
    const operation = body.operation;

    // Only verified accounts may create or accept invitations.
    if (!user.email_confirmed_at || !user.email) {
      return response({
        error: "Please verify your ATLAS email address first.",
      }, 403);
    }

    // CREATE INVITATION
    if (operation === "create") {
      const recipientEmail = String(body.recipient_email || "")
        .trim()
        .toLowerCase();

      const constellationId = String(body.constellation_id || "");

      if (!validEmail(recipientEmail)) {
        return response({ error: "Enter a valid recipient email address." }, 400);
      }

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(constellationId)) {
        return response({ error: "Invalid constellation." }, 400);
      }

      if (recipientEmail === user.email.trim().toLowerCase()) {
        return response({ error: "You cannot invite your own account." }, 400);
      }

      // Confirm that the caller owns this constellation.
      const { data: constellation, error: constellationError } = await admin
        .from("atlas_constellations")
        .select("id, owner_id")
        .eq("id", constellationId)
        .eq("owner_id", user.id)
        .maybeSingle();

      if (constellationError || !constellation) {
        return response({ error: "Your constellation could not be verified." }, 403);
      }

      // Limit invitation creation to three per hour.
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();

      const { count, error: countError } = await admin
        .from("atlas_ownership_invitations")
        .select("id", { count: "exact", head: true })
        .eq("inviter_id", user.id)
        .gte("created_at", since);

      if (countError) {
        return response({ error: "Could not verify invitation limits." }, 500);
      }

      if ((count ?? 0) >= 3) {
        return response({ error: "Invitation limit reached. Try again later." }, 429);
      }

      const token = randomToken();
      const tokenHash = await hashToken(token);

      const { error: insertError } = await admin
        .from("atlas_ownership_invitations")
        .insert({
          constellation_id: constellation.id,
          inviter_id: user.id,
          recipient_email: recipientEmail,
          token_hash: tokenHash,
          status: "pending",
        });

      if (insertError) {
        if (insertError.code === "23505") {
          return response({
            error: "A pending invitation already exists for this email.",
          }, 409);
        }

        return response({ error: "Could not create the invitation." }, 500);
      }

      // The raw token is returned only once. Only its hash is stored.
      const invitationUrl =
        `${SITE_URL}/moments.html#invite=${encodeURIComponent(token)}`;

      return response({
        success: true,
        invitation_url: invitationUrl,
        expires_in_days: 7,
        message: "Invitation created. Share this link privately with the recipient.",
      });
    }

    // ACCEPT INVITATION
    if (operation === "accept") {
      const token = String(body.token || "").trim();

      if (!/^[a-f0-9]{64}$/i.test(token)) {
        return response({ error: "Invalid invitation link." }, 400);
      }

      const tokenHash = await hashToken(token.toLowerCase());

      const { data: invitation, error: invitationError } = await admin
        .from("atlas_ownership_invitations")
        .select("id, recipient_email, status, expires_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();

      if (invitationError || !invitation) {
        return response({ error: "Invitation not found or invalid." }, 404);
      }

      if (invitation.status !== "pending") {
        return response({ error: "This invitation has already been used or revoked." }, 409);
      }

      if (new Date(invitation.expires_at).getTime() <= Date.now()) {
        await admin
          .from("atlas_ownership_invitations")
          .update({ status: "expired" })
          .eq("id", invitation.id)
          .eq("status", "pending");

        return response({ error: "This invitation has expired." }, 410);
      }

      if (
        invitation.recipient_email !== user.email.trim().toLowerCase()
      ) {
        return response({
          error: "Sign in using the verified email address to which this invitation was issued.",
        }, 403);
      }

      // The database function rechecks identity, expiry, ownership,
      // recipient eligibility and one-time acceptance atomically.
      const { error: transferError } = await admin.rpc(
        "atlas_complete_ownership_transfer",
        {
          p_invitation_id: invitation.id,
          p_actor_user_id: user.id,
        },
      );

      if (transferError) {
        return response({
          error: transferError.message || "Ownership transfer could not be completed.",
        }, 409);
      }

      return response({
        success: true,
        message: "Constellation ownership transferred successfully.",
      });
    }

    return response({ error: "Unknown operation." }, 400);
  } catch (error) {
    console.error("ATLAS ownership function error:", error);
    return response({ error: "An unexpected server error occurred." }, 500);
  }
});
