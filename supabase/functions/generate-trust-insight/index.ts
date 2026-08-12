import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const CARES_URL = "https://cares-assessment-framework.vercel.app";
const AMAZON_URL = "https://www.amazon.com/dp/PLACEHOLDER";

const ONE_THING: Record<string, string> = {
  Trust:
    "This week, write down three commitments you made to your team and check whether each one was completed on time.",
  Accountability:
    "The next time something goes wrong, lead with: 'What can we learn from this?' before anything else.",
  Innovation:
    "Block 15 minutes this week to ask one team member: 'What's an idea you've been sitting on?' and just listen.",
  Culture:
    "Identify one decision your team is waiting on you for and give them the authority to make it themselves.",
};

const GAP_HEADINGS: Record<string, string> = {
  Trust: "Your Foundation: Trust-Building",
  Accountability: "Your Focus: Accountability Without Fear",
  Innovation: "Your Focus: Creating Space for Ideas",
  Culture: "Your Focus: Building a High-Performing Culture",
};

const GAP_INSIGHTS: Record<string, string> = {
  Trust:
    "Your team may be holding back. Trust is built through consistency — small, repeated actions over time that show people you mean what you say. When follow-through is inconsistent, even small gaps create hesitation. In the CARES framework, this connects to Communicate and Relationships.",
  Accountability:
    "High-performing teams focus on learning, not blame. When the first response to a problem is identifying who is responsible, people begin to protect themselves rather than contribute. Accountability works best when it feels like support, not judgment. In CARES, this connects to Adapt and Empower.",
  Innovation:
    "When ideas stop flowing, it is usually a safety issue, not an idea issue. People are watching what happens when someone speaks up. If the environment does not consistently signal that voices matter, contributions slow down. In CARES, this connects to Communicate and Empower.",
  Culture:
    "Clarity and alignment are leadership responsibilities. When teams struggle with both, it is usually a signal that communication structures and decision-making need attention. Culture is built through daily leadership behaviors, not one-time initiatives. In CARES, this connects to Relationships and Stay Calm.",
};

function buildEmailHtml(params: {
  name: string | null;
  primary_gap: string;
  assessment_id: string;
}): string {
  const { name, primary_gap, assessment_id } = params;
  const greeting = name ? `Hi ${name},` : "Hi,";
  const heading = GAP_HEADINGS[primary_gap] ?? GAP_HEADINGS["Trust"];
  const insight = GAP_INSIGHTS[primary_gap] ?? GAP_INSIGHTS["Trust"];
  const oneThing = ONE_THING[primary_gap] ?? ONE_THING["Trust"];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Trust-to-Results Leadership Insight</title>
</head>
<body style="margin:0;padding:0;background:#07111f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#07111f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

          <!-- Header -->
          <tr>
            <td style="padding-bottom:28px;">
              <p style="margin:0 0 4px;color:#2dd4bf;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.1em;">Trust-to-Results Check-In</p>
              <h1 style="margin:0;color:#f1f5f9;font-size:22px;font-weight:800;">Your Leadership Insight</h1>
              <p style="margin:8px 0 0;color:#94a3b8;font-size:13px;">Based on Saby Waraich's article — "Psychological Safety Is Only the Beginning"</p>
            </td>
          </tr>

          <!-- Greeting -->
          <tr>
            <td style="padding-bottom:20px;">
              <p style="margin:0;color:#cbd5e1;font-size:14px;line-height:1.6;">${greeting}</p>
              <p style="margin:12px 0 0;color:#cbd5e1;font-size:14px;line-height:1.6;">
                Based on your responses, here is the leadership area that needs your attention most right now.
              </p>
            </td>
          </tr>

          <!-- Primary Gap Badge -->
          <tr>
            <td style="padding-bottom:24px;">
              <p style="margin:0 0 8px;color:#64748b;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">Your Primary Leadership Focus</p>
              <div style="display:inline-block;background:#0d3d38;border:1px solid #0d9488;border-radius:24px;padding:6px 20px;">
                <span style="color:#2dd4bf;font-size:14px;font-weight:700;">${primary_gap}</span>
              </div>
            </td>
          </tr>

          <!-- Insight Card -->
          <tr>
            <td style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:24px;margin-bottom:24px;">
              <p style="margin:0 0 8px;color:#2dd4bf;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">${heading}</p>
              <p style="margin:0;color:#cbd5e1;font-size:14px;line-height:1.7;">${insight}</p>
            </td>
          </tr>

          <tr><td style="height:24px;"></td></tr>

          <!-- One Thing to Try -->
          <tr>
            <td style="background:#0d2818;border:1px solid #14532d44;border-radius:12px;padding:20px;margin-bottom:24px;">
              <p style="margin:0 0 8px;color:#4ade80;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">One thing to try this week</p>
              <p style="margin:0;color:#f1f5f9;font-size:14px;line-height:1.6;">${oneThing}</p>
            </td>
          </tr>

          <tr><td style="height:24px;"></td></tr>

          <!-- CARES CTA -->
          <tr>
            <td style="background:linear-gradient(135deg,#042f2e,#0d3d38);border:1px solid #0d948844;border-radius:16px;padding:28px;text-align:center;margin-bottom:24px;">
              <h2 style="margin:0 0 8px;color:#f1f5f9;font-size:17px;font-weight:800;">Ready for your full leadership profile?</h2>
              <p style="margin:0 0 20px;color:#94a3b8;font-size:13px;line-height:1.5;">The CARES Leadership Diagnostic gives you a complete picture across all five dimensions — with a personalized report.</p>
              <a href="${CARES_URL}?utm_source=trust-email&utm_medium=email&utm_campaign=article2&id=${assessment_id}" style="display:inline-block;background:#0d9488;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:10px;">
                Take the CARES Diagnostic →
              </a>
            </td>
          </tr>

          <tr><td style="height:16px;"></td></tr>

          <!-- Book CTA -->
          <tr>
            <td style="background:linear-gradient(135deg,#0c1e35,#1e293b);border:1px solid #1d4ed844;border-radius:16px;padding:28px;text-align:center;margin-bottom:24px;">
              <p style="margin:0 0 8px;color:#94a3b8;font-size:13px;">Explore the CARES framework in full</p>
              <h3 style="margin:0 0 16px;color:#f1f5f9;font-size:15px;font-weight:700;">Scare to CARES by Saby Waraich</h3>
              <a href="${AMAZON_URL}" style="display:inline-block;background:#2563eb;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:10px;">
                Get the Book on Amazon
              </a>
            </td>
          </tr>

          <!-- Sign-off -->
          <tr>
            <td style="padding-top:24px;padding-bottom:8px;">
              <p style="margin:0;color:#94a3b8;font-size:14px;line-height:1.6;font-style:italic;">Lead Boldly, Stay Calm.</p>
              <p style="margin:4px 0 0;color:#f1f5f9;font-size:14px;font-weight:600;">— Saby</p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top:24px;border-top:1px solid #1e293b;text-align:center;">
              <p style="margin:0;color:#475569;font-size:12px;line-height:1.6;">
                You're receiving this because you completed the Trust-to-Results Check-In.<br />
                You have not been subscribed to any mailing list.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const { action } = body;

    // --- FETCH by ID ---
    if (action === "fetch") {
      const { id } = body;
      if (!id) return json({ error: "id is required" }, 400);

      const { data, error } = await supabase
        .from("trust_results")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error || !data) return json({ error: "Not found" }, 404);
      return json(data);
    }

    // --- TRACK CARES CTA ---
    if (action === "track_cares_cta") {
      const { id } = body;
      if (!id) return json({ error: "id is required" }, 400);

      await supabase
        .from("trust_results")
        .update({ cares_cta_clicked: true })
        .eq("id", id);

      return json({ success: true });
    }

    // --- INSERT (main flow) ---
    const { name, email, trust_score, accountability_style, innovation_score, culture_state, primary_gap } = body;

    if (!email || !email.includes("@")) {
      return json({ error: "Valid email is required" }, 400);
    }
    if (!primary_gap) {
      return json({ error: "primary_gap is required" }, 400);
    }

    // Dedup: same email + same primary_gap within last 60s
    const cutoff = new Date(Date.now() - 60 * 1000).toISOString();
    const { data: recent } = await supabase
      .from("trust_results")
      .select("id")
      .eq("email", email)
      .eq("primary_gap", primary_gap)
      .gte("created_at", cutoff)
      .limit(1)
      .maybeSingle();

    if (recent) {
      return json({ assessment_id: recent.id, deduplicated: true });
    }

    const { data: inserted, error: insertError } = await supabase
      .from("trust_results")
      .insert({
        id: crypto.randomUUID(),
        name: name || null,
        email,
        trust_score: trust_score ?? null,
        accountability_style: accountability_style ?? null,
        innovation_score: innovation_score ?? null,
        culture_state: culture_state ?? null,
        primary_gap,
        email_sent: false,
        cares_cta_clicked: false,
        article_source: "article-2-psych-safety",
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      console.error("Insert error:", insertError);
      return json({ error: "Failed to save result" }, 500);
    }

    const assessment_id = inserted.id;

    // Send email via Resend
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (resendApiKey) {
      const emailHtml = buildEmailHtml({ name, primary_gap, assessment_id });

      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Saby Waraich <reports@mail.scaretocares.com>",
          to: [email],
          reply_to: "saby@scaretocares.com",
          subject: "Your Trust-to-Results Leadership Insight — Saby Waraich",
          html: emailHtml,
        }),
      });

      if (emailResponse.ok) {
        await supabase
          .from("trust_results")
          .update({ email_sent: true })
          .eq("id", assessment_id);
      } else {
        const errData = await emailResponse.json();
        console.error("Resend error:", errData);
      }
    } else {
      console.warn("RESEND_API_KEY not set — email skipped");
    }

    return json({ assessment_id });
  } catch (err) {
    console.error("Unexpected error:", err);
    return json({ error: "Internal server error" }, 500);
  }
});
