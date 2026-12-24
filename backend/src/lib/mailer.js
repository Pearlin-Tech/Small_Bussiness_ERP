/**
 * Branded email templates & delivery helper for Bizora ERP.
 * - Uses Resend API if RESEND_API_KEY is set in backend/.env.
 * - Falls back cleanly (logs link/status on server only) when no mail provider is configured.
 */

export function buildInviteEmailHtml({ employeeName, businessName, roleLabel, setupLink }) {
  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; background:#f4f6f9; padding:32px 16px; color:#0f172a;">
    <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">
      <div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%); padding:22px 28px; color:#ffffff;">
        <div style="font-size:18px; font-weight:700; letter-spacing:-0.02em;">Bizora</div>
        <div style="font-size:12px; color:#cbd5e1; margin-top:2px;">Team Workspace Invitation</div>
      </div>
      <div style="padding:28px;">
        <h1 style="font-size:20px; margin:0 0 10px; color:#0f172a;">You’re invited to ${businessName}</h1>
        <p style="font-size:14px; line-height:1.6; color:#334155; margin:0 0 16px;">
          Hi ${employeeName}, you have been added to <strong>${businessName}</strong> as <strong>${roleLabel}</strong>.
          Click the button below to set your password and open your workspace.
        </p>
        <a href="${setupLink}" style="display:inline-block; background:#0d9488; color:#ffffff; text-decoration:none; font-weight:600; font-size:14px; padding:12px 22px; border-radius:10px;">
          Set password &amp; join workspace
        </a>
        <p style="font-size:12px; color:#64748b; line-height:1.5; margin:22px 0 0;">
          This secure setup link expires automatically. If you did not expect this invitation, you can ignore this email.
        </p>
      </div>
    </div>
  </div>`;
}

export function buildDeleteOtpHtml({ name, targetLabel, otp }) {
  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; background:#f4f6f9; padding:32px 16px; color:#0f172a;">
    <div style="max-width:480px; margin:0 auto; background:#ffffff; border:1px solid #fecaca; border-radius:16px; overflow:hidden;">
      <div style="background:#b91c1c; padding:20px 26px; color:#ffffff;">
        <div style="font-size:17px; font-weight:700;">Bizora Security Verification</div>
      </div>
      <div style="padding:26px;">
        <p style="font-size:14px; line-height:1.6; color:#334155; margin:0 0 14px;">
          Hi ${name}, enter this one-time verification code to confirm deleting <strong>${targetLabel}</strong>:
        </p>
        <div style="font-size:30px; font-weight:800; letter-spacing:0.28em; text-align:center; background:#fef2f2; color:#991b1b; padding:14px; border-radius:12px; border:1px solid #fecaca;">
          ${otp}
        </div>
        <p style="font-size:12px; color:#64748b; margin:16px 0 0;">
          This code expires in <strong>10 minutes</strong> and can only be used once. If you did not request this, ignore this email immediately.
        </p>
      </div>
    </div>
  </div>`;
}

export async function sendMail({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM || 'Bizora <onboarding@resend.dev>';

  if (!apiKey) {
    return { sent: false, provider: 'none' };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('Resend mail error:', res.status, errText);
    return { sent: false, provider: 'resend' };
  }

  return { sent: true, provider: 'resend' };
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildActionCodeHtml({ name, actionLabel, businessName, code, requesterName, minutes = 10 }) {
  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; background:#f4f6f9; padding:32px 16px; color:#0f172a;">
    <div style="max-width:480px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">
      <div style="background:#1e5b49; padding:20px 26px; color:#ffffff;">
        <div style="font-size:17px; font-weight:700;">Confirm an action in ${esc(businessName)}</div>
      </div>
      <div style="padding:26px;">
        <p style="font-size:14px; line-height:1.6; color:#334155; margin:0 0 14px;">
          Hi ${esc(name)}, ${esc(requesterName)} asked to <strong>${esc(actionLabel)}</strong>. Enter this code to approve it. It expires in ${minutes} minutes.
        </p>
        <div style="font-size:30px; font-weight:800; letter-spacing:0.28em; text-align:center; background:#f0f7f4; color:#1e5b49; padding:14px; border-radius:12px;">${esc(code)}</div>
        <p style="font-size:12px; color:#64748b; margin:16px 0 0;">If you did not expect this request, do not share the code and tell your owner.</p>
      </div>
    </div>
  </div>`;
}
